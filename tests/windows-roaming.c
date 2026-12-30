// Read-only Windows regression for the Friends preset on a 1024 x 720
// desktop (1024 x 768, 100% scaling). The user session must have applied
// Friends with wallpaper disabled. This never injects input or captures
// windows. It writes its own exclusive log alongside the test executable.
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
static BOOL contains(HRGN r, LONG x, LONG y) {
    return PtInRegion(r, x, y) != 0;
}

static int exercise(HWND window, HANDLE log) {
    HRGN region = CreateRectRgn(0, 0, 0, 0);
    if (!region)
        return 19;
    const ULONGLONG start = GetTickCount64();
    BOOL moved = FALSE, raised = FALSE, back = FALSE;
    int stable = 0, samples = 0, result = 20;
    unsigned previous = 0xffff;
    for (;;) {
        ULONGLONG dt = GetTickCount64() - start;
        if (dt > 82000)
            break;
        if (!ours(window)) {
            result = 21;
            break;
        }
        if (GetWindowRgn(window, region) == ERROR) {
            result = 22;
            break;
        }
        if (contains(region, 350, 320) || contains(region, 673, 303) ||
            contains(region, 15, 30) || !contains(region, 516, 225)) {
            result = 23;
            break;
        }
        ++samples;
        // No interaction is emitted. Compare the set of original positions
        // with newly occupied gaps and the air above the ledges.
        unsigned home = (contains(region,187,102) ? 1 : 0) |
                        (contains(region,512,102) ? 2 : 0) |
                        (contains(region,837,102) ? 4 : 0);
        unsigned gaps = (contains(region,325,88) ? 1 : 0) |
                        (contains(region,700,88) ? 2 : 0);
        BOOL high = FALSE;
        for (int x = 130; x < 890; x += 8)
            if (contains(region, x, 38)) {
                high = TRUE;
                break;
            }
        unsigned status = home | (gaps << 3) | (high ? 32 : 0);
        if (status != previous) {
            char line[100];
            int n = snprintf(line,sizeof(line),"%llu ms home=%u gaps=%u airborne=%d\r\n",dt,home,gaps,high);
            DWORD written = 0;
            if (!WriteFile(log,line,(DWORD)n,&written,NULL) || written != (DWORD)n) {
                result = 24;
                break;
            }
            previous = status;
        }
        if (home != 7 && gaps != 0) moved = TRUE;
        if (high) raised = TRUE;
        if (moved && raised && home == 7 && !gaps && !high) {
            if (++stable >= 20) {
                back = TRUE;
                result = 0;
                break;
            }
        } else stable = 0;
        Sleep(32);
    }
    DeleteObject(region);
    char summary[112];
    const int n = snprintf(summary,sizeof(summary),
        "status=%d samples=%d vacated=%d airborne=%d restored=%d\r\n",result,samples,moved,raised,back);
    DWORD written = 0;
    WriteFile(log,summary,(DWORD)n,&written,NULL);
    return result;
}

int WINAPI wWinMain(HINSTANCE app, HINSTANCE prev, PWSTR args, int show) {
    (void)app;
    (void)prev;
    (void)show;
    if (!args || *args != L'\0') return 11;
    SetProcessDPIAware();
    WCHAR file[MAX_PATH];
    DWORD len = GetModuleFileNameW(NULL,file,MAX_PATH);
    if (!len || len >= MAX_PATH) return 12;
    WCHAR *name = wcsrchr(file,L'\\');
    if (!name || _wcsicmp(name + 1,L"roamqa.exe")) return 13;
    Sleep(1000);
    if (GetSystemMetrics(SM_CMONITORS)!=1 || GetSystemMetrics(SM_CXSCREEN)!=1024 ||
        GetSystemMetrics(SM_CYSCREEN)!=768) return 15;
    HWND window=surface((POINT){516,225});
    if (!ours(window)) return 16;
    wcscpy(name+1,L"roamqa.log");
    HANDLE log=CreateFileW(file,GENERIC_WRITE,FILE_SHARE_READ,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);
    if(log==INVALID_HANDLE_VALUE)return 14;
    int status=exercise(window,log);
    CloseHandle(log);
    return status;
}
