// One isolated Windows 11 ARM64 / 1024x768 test. Launch only on a freshly
// applied Prism layout with the workbench hidden. No other windows qualify.
// It moves the music control to the bottom center, toggles the clock twice,
// then moves the clock. Undo that last move in the workbench after checking.
// For a saved layout with centered player, define PRISM_SETTLED to check
// the two calendar arrows in its place before exercising the clock.
// This optional helper is never linked into the app or included in installers.
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <stdio.h>
#include <wchar.h>

static HWND surface(POINT p) {
    HWND window = WindowFromPoint(p);
    return window ? GetAncestor(window, GA_ROOT) : NULL;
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
static BOOL allowed(HWND window, POINT p) {
    return window == surface(p) && ours(window) &&
        !(GetAsyncKeyState(VK_RBUTTON) & 0x8000) &&
        !(GetAsyncKeyState(VK_CONTROL) & 0x8000) &&
        !(GetAsyncKeyState(VK_MENU) & 0x8000) &&
        !(GetAsyncKeyState(VK_SHIFT) & 0x8000);
}
static int action(HWND window, POINT start, LONG endx) {
    if (!allowed(window, start) || (GetAsyncKeyState(VK_LBUTTON) & 0x8000))
        return 1;
    if (!send_mouse(start,MOUSEEVENTF_MOVE))
        return 2;
    Sleep(450);
    if (!cursor_at(start) || !allowed(window,start))
        return 3;
    if (!send_mouse(start,MOUSEEVENTF_LEFTDOWN))
        return 4;
    Sleep(85);
    POINT previous=start;
    int status=0;
    if (start.x != endx) {
        for(int i=1; i<=36; ++i) {
            double t=(double)i/36, easing=t*t*(3.0-2.0*t);
            POINT p={(LONG)(start.x+(endx-start.x)*easing+0.5),start.y};
            if (!cursor_at(previous) || !allowed(window,p)) {
                status=5;
                break;
            }
            if(!send_mouse(p,MOUSEEVENTF_MOVE)){
                status=6;
                break;
            }
            previous=p;
            Sleep(26);
        }
        if (!status) Sleep(780);
    }
    // Release even if focus or pointer ownership changed during a drag.
    if (!send_mouse(previous, MOUSEEVENTF_LEFTUP))
        return 7;
    if(!status && (!cursor_at(previous) || !allowed(window,previous)))
        return 8;
    Sleep(820);
    return status;
}
static int exercise(void){
    Sleep(1120);
    if (GetSystemMetrics(SM_CMONITORS) != 1 || GetSystemMetrics(SM_CXSCREEN) != 1024 ||
        GetSystemMetrics(SM_CYSCREEN) != 768)
        return 1;
    const POINT player={795,591}, fold={307,58}, clock={106,58}, park={521,400};
    HWND window=surface(player);
    if (!ours(window) || !allowed(window,fold) || !allowed(window,clock) || !allowed(window,park))
        return 2;
#ifdef PRISM_SETTLED
    const POINT next={306,301}, prev={62,301};
    int status=action(window,next,next.x);
    if (status) return 10+status;
    status=action(window,prev,prev.x);
#else
    int status=action(window,player,460);
#endif
    if (status) return 20+status;
    status=action(window,fold,fold.x);
    if (status) return 30+status;
    status=action(window,fold,fold.x);
    if (status) return 40+status;
    status=action(window,clock,434);
    if (status) return 50+status;
    if (!allowed(window,park) || !send_mouse(park,MOUSEEVENTF_MOVE))return 60;
    return 0;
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
    if (!name || _wcsicmp(name + 1, L"prismqa.exe"))
        return 13;
    wcscpy(name + 1, L"prismqa.log");
    HANDLE log = CreateFileW(file, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (log == INVALID_HANDLE_VALUE)
        return 14;
    int result = exercise();
    char report[128];
    int n = snprintf(report, sizeof(report),
#ifdef PRISM_SETTLED
                     "Glass test status=%d calendar next+previous, fold x2, clock (106,58)-(434,58)\r\n", result);
#else
                     "Glass test status=%d player (795,591)-(460,591), fold x2, clock (106,58)-(434,58)\r\n", result);
#endif
    DWORD done;
    WriteFile(log, report, (DWORD)n, &done, NULL);
    CloseHandle(log);
    return result;
}

