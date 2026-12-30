// One-shot guest test, run only on the freshly applied Friends scene of the
// Windows 11 ARM64 VM at 1024 x 768, 100% scaling, 1024 x 720 work area.
// This is never linked into DeskScene or included in an installer. Operates
// only inside a verified DeskScene desktop window. No guest media commands.
// One log is created per wallpaper mode. Existing logs stop repeat runs.
// Inspect the new position, then undo the final drag in the workbench.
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
    Sleep(225);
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
            Sleep(27);
        }
        if (!status) Sleep(420);
    }
    // Release even if focus or pointer ownership changed during a drag.
    if (!send_mouse(previous, MOUSEEVENTF_LEFTUP))
        return 7;
    if(!status && (!cursor_at(previous) || !allowed(window,previous)))
        return 8;
    Sleep(880);
    return status;
}

static const POINT cat = {187,102}, panda = {512,102}, bot = {837,102};
static const POINT next_month = {632,446}, previous_month = {392,446};
static const POINT start_focus = {817,426}, reset_focus = {882,426};
static const POINT gap = {350,320}, moved = {316,102};

static BOOL inside_region(HWND window, POINT point) {
    HRGN region = CreateRectRgn(0,0,0,0);
    if (!region) return FALSE;
    int type = GetWindowRgn(window, region);
    BOOL inside = (type != ERROR && PtInRegion(region, point.x,point.y));
    DeleteObject(region);
    return inside;
}

static int exercise(HWND window, BOOL transparent) {
    if (!allowed(window,cat) || !allowed(window,panda) ||
        !allowed(window,bot) || !allowed(window,start_focus) ||
        !allowed(window,reset_focus) || !allowed(window,next_month) ||
        !allowed(window,previous_month)) return 2;
    if (transparent) {
        if (!inside_region(window,cat) || !inside_region(window,panda) ||
            !inside_region(window,bot) || inside_region(window,moved) ||
            inside_region(window,gap)) return 3;
    } else if (!allowed(window,gap) || !allowed(window,moved)) return 4;
    const POINT taps[] = {cat,panda,bot,next_month,previous_month,start_focus,reset_focus};
    int total = transparent ? 3 : (int)(sizeof(taps) / sizeof(taps[0]));
    for (int i=0; i<total; ++i) {
        int outcome=action(window,taps[i],taps[i].x);
        if (outcome) return 10*(i+1)+outcome;
        if (i==5) Sleep(1550);
    }
    int status=action(window,cat,moved.x);
    if (status) return 80+status;
    if (transparent) {
        if (inside_region(window,cat) || !inside_region(window,moved) ||
            !inside_region(window,panda) || !inside_region(window,bot) ||
            inside_region(window,gap)) return 90;
        status=action(window,moved,moved.x);
        if (status) return 100+status;
    }
    if (!transparent && (!allowed(window,gap) || !send_mouse(gap,MOUSEEVENTF_MOVE)))
        return 110;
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
    if (!name || _wcsicmp(name + 1, L"friendqa.exe"))
        return 13;

    Sleep(1080);
    if (GetSystemMetrics(SM_CMONITORS)!=1 || GetSystemMetrics(SM_CXSCREEN)!=1024 ||
        GetSystemMetrics(SM_CYSCREEN)!=768) return 15;
    HWND window=surface(cat);
    if (!ours(window)) return 16;
    BOOL bare=surface(gap)!=window;
    wcscpy(name+1,bare?L"friendqa-bare.log":L"friendqa-glass.log");
    HANDLE log=CreateFileW(file,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);
    if (log==INVALID_HANDLE_VALUE) return 14;
    int result=exercise(window,bare);
    char report[192];
    int n=snprintf(report,sizeof(report),
        "Friends mode=%s status=%d verified target 1024x720; case: three pats, %sdrag (187,102)-(316,102)%s\r\n",
        bare?"transparent":"wallpaper",result,bare?"":"next/prev, start/reset, ",
        bare?", compare native regions and pat the new location":"");
    DWORD done;
    WriteFile(log,report,(DWORD)n,&done,NULL);
    CloseHandle(log);
    return result;
}
