// Optional, one-shot integration check for a dedicated Windows 11 test desktop.
// See docs/UTM.md. Uses the Windows mouse in the guest only. Build separately.
// It won't run unless this exact installation covers the entire drag path.
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <stdio.h>
#include <wchar.h>

static HWND surface(POINT p) {
    HWND window = WindowFromPoint(p);
    return window ? GetAncestor(window, GA_ROOT) : NULL;
}
static POINT position(int i) {
    POINT pt = {442 - (49 * i + 16) / 32, 273 - (218 * i + 16) / 32};
    return pt;
}
static BOOL ours(HWND window) {
    WCHAR wanted[MAX_PATH], image[MAX_PATH], title[96];
    RECT rect;
    DWORD pid = 0, len = MAX_PATH;
    if (!window || !IsWindowVisible(window) || !GetWindowRect(window, &rect) ||
        rect.left != 0 || rect.top != 0 || rect.right != 1024 || rect.bottom != 720 ||
        !GetWindowTextW(window, title, 96) || wcscmp(title, L"DeskScene \x00b7 Desktop"))
        return FALSE;
    DWORD folder = GetEnvironmentVariableW(L"LOCALAPPDATA", wanted, MAX_PATH);
    if (!folder || folder > MAX_PATH - 48)
        return FALSE;
    wcscat(wanted, L"\\Programs\\DeskScene\\DeskScene.exe");
    GetWindowThreadProcessId(window, &pid);
    HANDLE proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!proc)
        return FALSE;
    BOOL ok = QueryFullProcessImageNameW(proc, 0, image, &len) && !_wcsicmp(image, wanted);
    CloseHandle(proc);
    return ok;
}
static BOOL send_mouse(POINT point, DWORD flags) {
    INPUT mouse = {0};
    mouse.type = INPUT_MOUSE;
    mouse.mi.dwFlags = flags;
    if (flags & MOUSEEVENTF_MOVE) {
        mouse.mi.dwFlags |= MOUSEEVENTF_ABSOLUTE;
        mouse.mi.dx = (point.x * 65536L + 32768L) / 1024L;
        mouse.mi.dy = (point.y * 65536L + 32768L) / 768L;
    }
    return SendInput(1, &mouse, sizeof(mouse)) == 1;
}
static BOOL cursor_at(POINT point) {
    POINT actual;
    return GetCursorPos(&actual) && actual.x == point.x && actual.y == point.y;
}
static int exercise(void) {
    Sleep(950);
    if (GetSystemMetrics(SM_CMONITORS) != 1 || GetSystemMetrics(SM_CXSCREEN) != 1024 ||
        GetSystemMetrics(SM_CYSCREEN) != 768 || (GetAsyncKeyState(VK_LBUTTON) & 0x8000) ||
        (GetAsyncKeyState(VK_RBUTTON) & 0x8000))
        return 1;
    POINT start = position(0);
    HWND window = surface(start);
    if (!ours(window))
        return 2;
    for (int i = 0; i <= 32; ++i)
        if (window != surface(position(i)))
            return 3;
    if (!send_mouse(start, MOUSEEVENTF_MOVE))
        return 4;
    Sleep(140);
    if (!cursor_at(start) || !ours(window) || window != surface(start))
        return 5;
    if (!send_mouse(start, MOUSEEVENTF_LEFTDOWN))
        return 6;
    Sleep(120);
    int status = 0;
    for (int i = 1; i <= 32; ++i) {
        POINT p = position(i);
        if (!cursor_at(position(i - 1)) || window != surface(p) || !ours(window)) {
            status = 7;
            break;
        }
        if (!send_mouse(p, MOUSEEVENTF_MOVE)) {
            status = 8;
            break;
        }
        Sleep(24);
    }
    Sleep(100);
    // Always release the left button, including on cancellation.
    if (!send_mouse(start, MOUSEEVENTF_LEFTUP))
        return 9;
    if (!status && !cursor_at(position(32)))
        return 10;
    return status;
}
int WINAPI wWinMain(HINSTANCE app, HINSTANCE prev, PWSTR args, int show) {
    (void)app;
    (void)prev;
    (void)show;
    if (*args != L'\0')
        return 11;
    SetProcessDPIAware();
    WCHAR file[MAX_PATH];
    DWORD len = GetModuleFileNameW(NULL, file, MAX_PATH);
    if (!len || len >= MAX_PATH)
        return 12;
    WCHAR *name = wcsrchr(file, L'\\');
    if (!name || _wcsicmp(name + 1, L"tideqa.exe"))
        return 13;
    wcscpy(name + 1, L"tideqa.log");
    HANDLE log = CreateFileW(file, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (log == INVALID_HANDLE_VALUE)
        return 14;
    int result = exercise();
    char report[128];
    int n = snprintf(report, sizeof(report),
                     "Tide mouse input status=%d path=(442,273)-(393,55)\r\n", result);
    DWORD done;
    WriteFile(log, report, (DWORD)n, &done, NULL);
    CloseHandle(log);
    return result;
}
