#define COBJMACROS
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <exdisp.h>
#include <shlguid.h>
#include <servprov.h>
#include <dwmapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <wchar.h>
#include "bridge.h"

static char *utf8(const wchar_t *in) {
    int len = WideCharToMultiByte(CP_UTF8, 0, in, -1, NULL, 0, 0, 0);
    char *s = calloc(len + 1, 1);
    if (s && len)
        WideCharToMultiByte(CP_UTF8, 0, in, -1, s, len, 0, 0);
    return s;
}
static DRect fromRect(RECT r) {
    DRect d = {r.left, r.top, r.right - r.left, r.bottom - r.top};
    return d;
}
typedef struct {
    void *ctx;
    ScreenCb cb;
} ScreenJob;
static BOOL CALLBACK screenEnum(HMONITOR display, HDC dc, LPRECT r, LPARAM ptr) {
    (void)dc;
    (void)r;
    ScreenJob *job = (ScreenJob *)ptr;
    MONITORINFOEXW info = {0};
    info.cbSize = sizeof(info);
    if (!GetMonitorInfoW(display, (LPMONITORINFO)&info))
        return TRUE;
    int main = (info.dwFlags & MONITORINFOF_PRIMARY) != 0;
    DISPLAY_DEVICEW dev = {0};
    dev.cb = sizeof(dev);
    EnumDisplayDevicesW(info.szDevice, 0, &dev, 0);
    char *name = utf8(dev.DeviceString[0] ? dev.DeviceString : info.szDevice);
    char *id = utf8(info.szDevice);
    UINT x = 96, y = 96;
    HMODULE sh = LoadLibraryExW(L"shcore.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
    if (sh) {
        typedef HRESULT(WINAPI * GetDpi)(HMONITOR, int, UINT *, UINT *);
        GetDpi f = (GetDpi)(void *)GetProcAddress(sh, "GetDpiForMonitor");
        if (f)
            f(display, 0, &x, &y);
        FreeLibrary(sh);
    }
    job->cb(job->ctx, main ? "main" : id, name, fromRect(info.rcWork), x / 96.0, main);
    free(id);
    free(name);
    return TRUE;
}
void ds_displays(void *ctx, ScreenCb cb) {
    ScreenJob job = {ctx, cb};
    EnumDisplayMonitors(NULL, NULL, screenEnum, (LPARAM)&job);
}
typedef struct {
    void *ctx;
    WindowCb cb;
} WindowJob;
static BOOL usableWindow(HWND w, DWORD *pid) {
    if (!IsWindowVisible(w) || IsIconic(w) || GetWindow(w, GW_OWNER) ||
        (GetWindowLongPtrW(w, GWL_EXSTYLE) & WS_EX_TOOLWINDOW))
        return FALSE;
    if (w == GetShellWindow() || w == GetDesktopWindow())
        return FALSE;
    DWORD cloaked = 0;
    if (SUCCEEDED(DwmGetWindowAttribute(w, DWMWA_CLOAKED, &cloaked, sizeof(cloaked))) && cloaked)
        return FALSE;
    GetWindowThreadProcessId(w, pid);
    return *pid && *pid != GetCurrentProcessId();
}
static uint64_t processStart(HANDLE proc) {
    FILETIME created, ended, kernel, user;
    if (!GetProcessTimes(proc, &created, &ended, &kernel, &user))
        return 0;
    return ((uint64_t)created.dwHighDateTime << 32) | created.dwLowDateTime;
}
static BOOL CALLBACK windowEnum(HWND w, LPARAM ptr) {
    WindowJob *job = (WindowJob *)ptr;
    DWORD pid = 0;
    if (!usableWindow(w, &pid))
        return TRUE;
    RECT frame;
    if (!GetWindowRect(w, &frame) || frame.right - frame.left < 100 || frame.bottom - frame.top < 75)
        return TRUE;
    wchar_t title[1024] = {0};
    if (!GetWindowTextW(w, title, 1024))
        return TRUE;
    wchar_t name[2048] = {0};
    DWORD len = 2048;
    HANDLE proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!proc)
        return TRUE;
    uint64_t instance = processStart(proc);
    BOOL ok = QueryFullProcessImageNameW(proc, 0, name, &len);
    CloseHandle(proc);
    if (!ok)
        return TRUE;
    wchar_t *file = wcsrchr(name, L'\\');
    char *app = utf8(file ? file + 1 : name), *caption = utf8(title);
    char handle[128];
    snprintf(handle, sizeof(handle), "%llu:%lu", (unsigned long long)(UINT_PTR)w, (unsigned long)pid);
    if (IsZoomed(w)) {
        WINDOWPLACEMENT placement = {0};
        placement.length = sizeof(placement);
        if (GetWindowPlacement(w, &placement))
            frame = placement.rcNormalPosition;
    }
    job->cb(job->ctx, handle, app, app, caption, fromRect(frame), IsZoomed(w) ? 1 : 0, instance);
    free(app);
    free(caption);
    return TRUE;
}
int ds_windows(void *ctx, WindowCb cb, int prompt) {
    (void)prompt;
    WindowJob job = {ctx, cb};
    EnumWindows(windowEnum, (LPARAM)&job);
    return 0;
}
int ds_move(const char *id, DRect d, int maximized, uint64_t instance) {
    unsigned long long key = 0;
    unsigned long given = 0;
    if (sscanf(id, "%llu:%lu", &key, &given) != 2)
        return -1;
    HWND w = (HWND)(UINT_PTR)key;
    DWORD pid = 0;
    if (!usableWindow(w, &pid) || pid != given)
        return -1;
    if (instance) {
        HANDLE proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
        if (!proc)
            return -1;
        uint64_t start = processStart(proc);
        CloseHandle(proc);
        if (instance != start)
            return -1;
    }
    if (IsZoomed(w))
        ShowWindowAsync(w, SW_RESTORE);
    BOOL ok =
        SetWindowPos(w, NULL, d.x, d.y, d.w, d.h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
    if (ok && maximized)
        ShowWindowAsync(w, SW_MAXIMIZE);
    return ok ? 0 : -1;
}
static IFolderView *desktop(void) {
    IShellWindows *windows = NULL;
    IDispatch *dispatch = NULL;
    IServiceProvider *provider = NULL;
    IShellBrowser *browser = NULL;
    IShellView *view = NULL;
    IFolderView *folder = NULL;
    VARIANT location, root;
    VariantInit(&location);
    VariantInit(&root);
    V_VT(&location) = VT_I4;
    V_I4(&location) = CSIDL_DESKTOP;
    LONG hwnd = 0;
    if (FAILED(CoCreateInstance(&CLSID_ShellWindows, NULL, CLSCTX_ALL, &IID_IShellWindows,
                                (void **)&windows)))
        goto end;
    if (IShellWindows_FindWindowSW(windows, &location, &root, SWC_DESKTOP, &hwnd, SWFO_NEEDDISPATCH,
                                   &dispatch) != S_OK ||
        !dispatch)
        goto end;
    if (FAILED(IDispatch_QueryInterface(dispatch, &IID_IServiceProvider, (void **)&provider)))
        goto end;
    if (FAILED(IServiceProvider_QueryService(provider, &SID_STopLevelBrowser, &IID_IShellBrowser,
                                             (void **)&browser)))
        goto end;
    if (FAILED(IShellBrowser_QueryActiveShellView(browser, &view)))
        goto end;
    IShellView_QueryInterface(view, &IID_IFolderView, (void **)&folder);
end:
    if (view)
        IShellView_Release(view);
    if (browser)
        IShellBrowser_Release(browser);
    if (provider)
        IServiceProvider_Release(provider);
    if (dispatch)
        IDispatch_Release(dispatch);
    if (windows)
        IShellWindows_Release(windows);
    return folder;
}
static int icons(void *ctx, IconCb cb, const DIcon *updates, size_t count) {
    HRESULT init = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    IFolderView *f = desktop();
    IShellView *view = NULL;
    HWND desktopWindow = NULL;
    int status = -1, n = 0;
    if (!f)
        goto end;
    if (updates && IFolderView_GetAutoArrange(f) == S_OK) {
        status = -3;
        goto end;
    }
    if (SUCCEEDED(IFolderView_QueryInterface(f, &IID_IShellView, (void **)&view)))
        IShellView_GetWindow(view, &desktopWindow);
    if (FAILED(IFolderView_ItemCount(f, SVGIO_ALLVIEW, &n)))
        goto end;
    POINT origin = {0, 0};
    if (desktopWindow)
        ClientToScreen(desktopWindow, &origin);
    status = 0;
    for (int i = 0; i < n; i++) {
        PITEMID_CHILD item = NULL;
        PWSTR decoded = NULL;
        POINT point = {0, 0};
        if (FAILED(IFolderView_Item(f, i, &item)) || !item)
            continue;
        if (SUCCEEDED(
                SHGetNameFromIDList((PCIDLIST_ABSOLUTE)item, SIGDN_DESKTOPABSOLUTEPARSING, &decoded)) &&
            decoded) {
            char *name = utf8(decoded);
            if (name && cb && SUCCEEDED(IFolderView_GetItemPosition(f, item, &point))) {
                cb(ctx, name, point.x + origin.x, point.y + origin.y);
            } else if (name && updates) {
                for (size_t j = 0; j < count; j++)
                    if (strcmp(name, updates[j].id) == 0) {
                        point.x = updates[j].x - origin.x;
                        point.y = updates[j].y - origin.y;
                        PCUITEMID_CHILD selection = item;
                        if (SUCCEEDED(IFolderView_SelectAndPositionItems(f, 1, &selection, &point,
                                                                         SVSI_POSITIONITEM)))
                            status++;
                        break;
                    }
            }
            free(name);
            CoTaskMemFree(decoded);
        }
        CoTaskMemFree(item);
    }
end:
    if (view)
        IShellView_Release(view);
    if (f)
        IFolderView_Release(f);
    if (SUCCEEDED(init))
        CoUninitialize();
    return status;
}
int ds_icons(void *ctx, IconCb cb) {
    return icons(ctx, cb, NULL, 0);
}
int ds_set_icons(const DIcon *items, size_t count) {
    return icons(NULL, NULL, items, count);
}
int ds_player(int command) {
    int op = command == 0  ? APPCOMMAND_MEDIA_PLAY_PAUSE
             : command < 0 ? APPCOMMAND_MEDIA_PREVIOUSTRACK
                           : APPCOMMAND_MEDIA_NEXTTRACK;
    HWND w = GetShellWindow();
    DWORD_PTR r = 0;
    return w && SendMessageTimeoutW(w, WM_APPCOMMAND, (WPARAM)w, MAKELPARAM(0, op), SMTO_ABORTIFHUNG,
                                    500, &r)
               ? 0
               : -1;
}
int ds_open(const wchar_t *path) {
    return (INT_PTR)ShellExecuteW(NULL, L"open", path, NULL, NULL, SW_SHOWNORMAL) > 32 ? 0 : -1;
}
void ds_plane(void *window, DRect d) {
    HWND w = (HWND)window;
    SetWindowLongPtrW(w, GWL_EXSTYLE,
                      (GetWindowLongPtrW(w, GWL_EXSTYLE) | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW);
    SetWindowPos(w, HWND_BOTTOM, d.x, d.y, d.w, d.h, SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED);
}
void ds_hit(void *window, const DRect *rects, size_t count, int full) {
    HWND w = (HWND)window;
    if (full) {
        SetWindowRgn(w, NULL, TRUE);
        return;
    }
    double ratio = GetDpiForWindow(w) / 96.0;
    HRGN combined = CreateRectRgn(0, 0, 0, 0);
    for (size_t i = 0; i < count; i++) {
        DRect b = rects[i];
        HRGN panel = CreateRectRgn((int)(b.x * ratio), (int)(b.y * ratio),
                                   (int)((b.x + b.w) * ratio + 1), (int)((b.y + b.h) * ratio + 1));
        CombineRgn(combined, combined, panel, RGN_OR);
        DeleteObject(panel);
    }
    if (!SetWindowRgn(w, combined, TRUE))
        DeleteObject(combined);
}

int ds_app_icon(const wchar_t *path, unsigned char *out) {
    // Icon requests run on pooled background threads. Initialize the shell's
    // COM context on this thread and prefer higher resolution app resources.
    HRESULT init = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    SHFILEINFOW info = {0};
    const wchar_t *ext = wcsrchr(path, L'.');
    if (ext && !_wcsicmp(ext, L".exe"))
        SHDefExtractIconW(path, 0, 0, &info.hIcon, NULL, MAKELONG(96, 16));
    if (!info.hIcon)
        SHGetFileInfoW(path, 0, &info, sizeof(info), SHGFI_ICON | SHGFI_LARGEICON);
    if (SUCCEEDED(init))
        CoUninitialize();
    if (!info.hIcon)
        return 0;
    BITMAPINFO header = {0};
    header.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    header.bmiHeader.biWidth = 96;
    header.bmiHeader.biHeight = -96;
    header.bmiHeader.biPlanes = 1;
    header.bmiHeader.biBitCount = 32;
    header.bmiHeader.biCompression = BI_RGB;
    HDC dc = CreateCompatibleDC(NULL);
    void *bits = NULL;
    HBITMAP icon = CreateDIBSection(dc, &header, DIB_RGB_COLORS, &bits, NULL, 0);
    int status = 0;
    if (icon && bits) {
        HGDIOBJ previous = SelectObject(dc, icon);
        memset(bits, 0, 96 * 96 * 4);
        if (DrawIconEx(dc, 0, 0, info.hIcon, 96, 96, 0, NULL, DI_NORMAL)) {
            GdiFlush();
            for (int i = 0; i < 96 * 96; i++) {
                unsigned char *rgba = out + 4 * i, *bgra = (unsigned char *)bits + 4 * i;
                rgba[0] = bgra[2];
                rgba[1] = bgra[1];
                rgba[2] = bgra[0];
                rgba[3] = bgra[3];
                if (rgba[3])
                    status = 1;
            }
        }
        SelectObject(dc, previous);
        DeleteObject(icon);
    }
    DeleteDC(dc);
    DestroyIcon(info.hIcon);
    return status;
}

/* The only command we register is this executable with a fixed login marker.
 * A smoke binary never opens a real startup key. */
static const wchar_t *login_key(wchar_t scratch[96]) {
#ifdef DESKSCENE_SMOKE
    swprintf(scratch, 96, L"Software\\DeskScene.LoginTest.%lu", GetCurrentProcessId());
    return scratch;
#else
    (void)scratch;
    return L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
#endif
}
static int login_value(HKEY key, const wchar_t *command) {
    wchar_t value[300] = {0};
    DWORD cb = sizeof(value), type = 0;
    LONG rc = RegQueryValueExW(key, L"DeskScene", NULL, &type, (LPBYTE)value, &cb);
    if (rc == ERROR_FILE_NOT_FOUND)
        return DS_LOGIN_OFF;
    if (rc == ERROR_MORE_DATA || (rc == ERROR_SUCCESS && type != REG_SZ))
        return DS_LOGIN_CONFLICT;
    if (rc != ERROR_SUCCESS)
        return DS_LOGIN_ERROR;
    size_t n = wcslen(command) + 1;
    if (cb != n * sizeof(wchar_t) || value[n - 1] != 0 || wcslen(value) != n - 1)
        return DS_LOGIN_CONFLICT;
    return CompareStringOrdinal(value, -1, command, -1, TRUE) == CSTR_EQUAL ? DS_LOGIN_ON
                                                                            : DS_LOGIN_CONFLICT;
}
int ds_login_item(int action) {
    if (action == DS_LOGIN_SETTINGS) {
#ifdef DESKSCENE_SMOKE
        return DS_LOGIN_UNAVAILABLE;
#else
        return (INT_PTR)ShellExecuteW(NULL, L"open", L"ms-settings:startupapps", NULL, NULL,
                                      SW_SHOWNORMAL) > 32
                   ? DS_LOGIN_OFF
                   : DS_LOGIN_ERROR;
#endif
    }
    wchar_t exe[261], command[280], name[96];
    DWORD len = GetModuleFileNameW(NULL, exe, 261);
    if (!len || len >= 261 || len + wcslen(L"\"\" --login") > 260)
        return DS_LOGIN_TOO_LONG;
    if (swprintf(command, 280, L"\"%ls\" --login", exe) < 0)
        return DS_LOGIN_ERROR;
    const wchar_t *path = login_key(name);
    HKEY key;
    REGSAM access = KEY_QUERY_VALUE | KEY_WOW64_64KEY;
    if (action != DS_LOGIN_STATUS)
        access |= KEY_SET_VALUE;
    LONG rc = RegOpenKeyExW(HKEY_CURRENT_USER, path, 0, access, &key);
    if (rc == ERROR_FILE_NOT_FOUND) {
        if (action != DS_LOGIN_ENABLE)
            return DS_LOGIN_OFF;
#ifdef DESKSCENE_SMOKE
        DWORD opt = REG_OPTION_VOLATILE;
#else
        DWORD opt = REG_OPTION_NON_VOLATILE;
#endif
        rc = RegCreateKeyExW(HKEY_CURRENT_USER, path, 0, NULL, opt, access, NULL, &key, NULL);
    }
    if (rc != ERROR_SUCCESS)
        return DS_LOGIN_ERROR;
    int state = login_value(key, command);
    if (state == DS_LOGIN_OFF && action == DS_LOGIN_ENABLE) {
        rc = RegSetValueExW(key, L"DeskScene", 0, REG_SZ, (const BYTE *)command,
                            (DWORD)((wcslen(command) + 1) * sizeof(wchar_t)));
    } else if (state == DS_LOGIN_ON && action == DS_LOGIN_DISABLE) {
        rc = RegDeleteValueW(key, L"DeskScene");
    }
    if (rc != ERROR_SUCCESS)
        state = DS_LOGIN_ERROR;
    else if (action != DS_LOGIN_STATUS)
        state = login_value(key, command);
    RegCloseKey(key);
#ifdef DESKSCENE_SMOKE
    if (state == DS_LOGIN_OFF && action == DS_LOGIN_DISABLE)
        RegDeleteKeyExW(HKEY_CURRENT_USER, path, KEY_WOW64_64KEY, 0);
#endif
    return state;
}

#ifdef DESKSCENE_SMOKE
/* A foreign command at an isolated test location must survive both operations. */
int ds_login_conflict_test(void) {
    wchar_t name[96];
    const wchar_t *path = login_key(name);
    const wchar_t other[] = L"\"different-path\\DeskScene.exe\" --login";
    HKEY key;
    DWORD created = 0;
    LONG rc = RegCreateKeyExW(HKEY_CURRENT_USER, path, 0, NULL, REG_OPTION_VOLATILE,
                              KEY_SET_VALUE | KEY_QUERY_VALUE | KEY_WOW64_64KEY, NULL, &key, &created);
    if (rc != ERROR_SUCCESS)
        return 0;
    if (created != REG_CREATED_NEW_KEY) {
        RegCloseKey(key);
        return 0;
    }
    rc = RegSetValueExW(key, L"DeskScene", 0, REG_SZ, (const BYTE *)other, sizeof(other));
    int kept = rc == ERROR_SUCCESS && ds_login_item(DS_LOGIN_STATUS) == DS_LOGIN_CONFLICT &&
               ds_login_item(DS_LOGIN_ENABLE) == DS_LOGIN_CONFLICT &&
               ds_login_item(DS_LOGIN_DISABLE) == DS_LOGIN_CONFLICT &&
               login_value(key, other) == DS_LOGIN_ON;
    RegCloseKey(key);
    return RegDeleteKeyExW(HKEY_CURRENT_USER, path, KEY_WOW64_64KEY, 0) == ERROR_SUCCESS && kept;
}
#endif
