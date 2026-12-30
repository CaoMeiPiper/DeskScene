// Windows-only throwaway fixture. Parent owns the two windows and both
// delete-on-close marker handles. No existing desktop item is a target.
#include "windows.c"
#include <stdarg.h>
// Run from an empty, dedicated %TEMP%\dsrestore140-X directory (X = a..z).
static WCHAR QA_ROOT[MAX_PATH], DESK[MAX_PATH], QA_RUN[MAX_PATH], QA_LOG[MAX_PATH];
static WCHAR itemA[MAX_PATH], itemB[MAX_PATH], tempResults[MAX_PATH];
static const WCHAR *qaFiles[] = {itemA, itemB};
static BOOL initPaths(void) {
    WCHAR exe[MAX_PATH], temp[MAX_PATH];
    DWORD n = GetTempPathW(MAX_PATH, temp), len = GetModuleFileNameW(NULL, exe, MAX_PATH);
    if (!n || n > MAX_PATH - 88 || !len || len >= MAX_PATH)
        return FALSE;
    WCHAR *name = wcsrchr(exe, L'\\');
    if (!name || _wcsicmp(name + 1, L"dsorigin.exe"))
        return FALSE;
    *name = 0;
    wcscat(temp, L"dsrestore140-");
    size_t m = wcslen(temp);
    if (wcslen(exe) != m + 1 || _wcsnicmp(temp, exe, m) || exe[m] < 'a' || exe[m] > 'z')
        return FALSE;
    wcscpy(QA_ROOT, exe);
    swprintf(QA_RUN, MAX_PATH, L"%ls\\probe.exe", exe);
    swprintf(QA_LOG, MAX_PATH, L"%ls\\recovery.log", exe);
    swprintf(tempResults, MAX_PATH, L"%ls\\QA-results", exe);
    DWORD u = GetEnvironmentVariableW(L"USERPROFILE", DESK, MAX_PATH);
    if (!u || u > MAX_PATH - 70)
        return FALSE;
    wcscat(DESK, L"\\Desktop");
    swprintf(itemA, MAX_PATH, L"%ls\\DeskScene-QA-71461-A.txt", DESK);
    swprintf(itemB, MAX_PATH, L"%ls\\DeskScene-QA-71461-B.txt", DESK);
    return TRUE;
}
static const char *qaSuffix[] = {"\\DeskScene-QA-71461-A.txt", "\\DeskScene-QA-71461-B.txt"};
static HANDLE report = INVALID_HANDLE_VALUE, files[2] = {INVALID_HANDLE_VALUE, INVALID_HANDLE_VALUE};
static HWND windowsQA[2] = {0};
static void traceQa(const char *fmt, ...) {
    char txt[1024];
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(txt, sizeof(txt) - 2, fmt, ap);
    va_end(ap);
    if (n < 0 || n >= (int)sizeof(txt) - 2)
        return;
    txt[n++] = '\n';
    DWORD wrote;
    WriteFile(report, txt, n, &wrote, NULL);
    FlushFileBuffers(report);
}
static void pumpQa(DWORD ms) {
    ULONGLONG end = GetTickCount64() + ms;
    do {
        MSG msg;
        while (PeekMessageW(&msg, NULL, 0, 0, PM_REMOVE)) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        Sleep(12);
    } while (GetTickCount64() < end);
}
typedef struct {
    char *id;
    int x, y;
} I;
typedef struct {
    I v[1024];
    int n, failed;
} Snapshot;
static Snapshot original, initial, now;
static void resetQa(Snapshot *s) {
    for (int i = 0; i < s->n; i++)
        free(s->v[i].id);
    s->n = 0;
    s->failed = 0;
}
static void addQa(void *ctx, const char *id, int x, int y) {
    Snapshot *s = ctx;
    if (s->n >= 1024) {
        s->failed = 1;
        return;
    }
    char *value = _strdup(id);
    if (!value) {
        s->failed = 1;
        return;
    }
    s->v[s->n++] = (I){value, x, y};
}
static BOOL readQa(Snapshot *s) {
    resetQa(s);
    return ds_icons(s, addQa) >= 0 && !s->failed;
}
static int which(const char *id) {
    for (int j = 0; j < 2; j++) {
        size_t n = strlen(id), m = strlen(qaSuffix[j]);
        if (n > m && !_stricmp(id + n - m, qaSuffix[j]))
            return j;
    }
    return -1;
}
static BOOL equalQa(Snapshot *a, Snapshot *b, BOOL all) {
    int ca = 0, cb = 0;
    for (int i = 0; i < b->n; i++)
        if (all || which(b->v[i].id) < 0)
            cb++;
    for (int i = 0; i < a->n; i++) {
        I v = a->v[i];
        if (!all && which(v.id) >= 0)
            continue;
        ca++;
        BOOL found = FALSE;
        for (int j = 0; j < b->n; j++) {
            I w = b->v[j];
            if (!strcmp(v.id, w.id) && v.x == w.x && v.y == w.y) {
                found = TRUE;
                break;
            }
        }
        if (!found)
            return FALSE;
    }
    return ca == cb;
}
static int pairQa(Snapshot *s) {
    int mask = 0;
    for (int i = 0; i < s->n; i++) {
        int j = which(s->v[i].id);
        if (j >= 0)
            mask |= 1 << j;
    }
    return mask;
}
static BOOL waitQa(int mask) {
    for (int i = 0; i < 65; i++) {
        pumpQa(125);
        if (readQa(&now) && pairQa(&now) == mask && equalQa(&original, &now, FALSE))
            return TRUE;
    }
    return FALSE;
}
static void numQa(const WCHAR *key, int i) {
    WCHAR text[32];
    swprintf(text, 32, L"%d", i);
    SetEnvironmentVariableW(key, text);
}
typedef struct {
    RECT normal;
    BOOL zoom;
} Captured;
static BOOL captureQa(Captured p[2]) {
    for (int i = 0; i < 2; i++) {
        WINDOWPLACEMENT pl = {.length = sizeof(WINDOWPLACEMENT)};
        if (!IsWindowVisible(windowsQA[i]) || IsIconic(windowsQA[i]) ||
            !GetWindowPlacement(windowsQA[i], &pl))
            return FALSE;
        p[i].normal = pl.rcNormalPosition;
        p[i].zoom = !!IsZoomed(windowsQA[i]);
    }
    return TRUE;
}
static BOOL compareQa(Captured a[2], Captured b[2]) {
    for (int i = 0; i < 2; i++)
        if (!EqualRect(&a[i].normal, &b[i].normal) || a[i].zoom != b[i].zoom)
            return FALSE;
    return TRUE;
}
static BOOL desktopSafe(void) {
    PWSTR path = NULL;
    HRESULT hr = SHGetKnownFolderPath(&FOLDERID_Desktop, KF_FLAG_DEFAULT, NULL, &path);
    BOOL same = SUCCEEDED(hr) && path && !_wcsicmp(path, DESK);
    if (path)
        CoTaskMemFree(path);
    DWORD attr = GetFileAttributesW(DESK);
    if (!same || attr == INVALID_FILE_ATTRIBUTES || !(attr & FILE_ATTRIBUTE_DIRECTORY) ||
        (attr & FILE_ATTRIBUTE_REPARSE_POINT) || GetDriveTypeW(L"C:\\") != DRIVE_FIXED)
        return FALSE;
    for (int i = 0; i < 2; i++)
        if (GetFileAttributesW(qaFiles[i]) != INVALID_FILE_ATTRIBUTES ||
            GetLastError() != ERROR_FILE_NOT_FOUND)
            return FALSE;
    return TRUE;
}
static BOOL addMarker(int i) {
    files[i] = CreateFileW(qaFiles[i], GENERIC_WRITE | DELETE, FILE_SHARE_READ | FILE_SHARE_DELETE, NULL,
                           CREATE_NEW, FILE_ATTRIBUTE_NORMAL | FILE_FLAG_DELETE_ON_CLOSE, NULL);
    if (files[i] == INVALID_HANDLE_VALUE)
        return FALSE;
    const char msg[] =
        "Temporary DeskScene window layout check. This file is deleted when its creator exits.\r\n";
    DWORD n;
    if (!WriteFile(files[i], msg, sizeof(msg) - 1, &n, NULL) || n != sizeof(msg) - 1)
        return FALSE;
    FlushFileBuffers(files[i]);
    SHChangeNotify(SHCNE_CREATE, SHCNF_PATHW | SHCNF_FLUSH, qaFiles[i], NULL);
    return TRUE;
}
static void clearMarkers(void) {
    for (int i = 0; i < 2; i++)
        if (files[i] != INVALID_HANDLE_VALUE) {
            CloseHandle(files[i]);
            files[i] = INVALID_HANDLE_VALUE;
            SHChangeNotify(SHCNE_DELETE, SHCNF_PATHW | SHCNF_FLUSH, qaFiles[i], NULL);
        }
}
// The last round asks this controller to minimize and re-show its second window.
// Only commands from this run's private log are considered, never a user window.
static void checkFixtureLog(int *step) {
    if (*step >= 2)
        return;
    WCHAR path[MAX_PATH];
    int n = swprintf(path, MAX_PATH, L"%ls\\89f3c286085a41838b6a75536c8dcb61\\results.log", tempResults);
    if (n <= 0 || n >= MAX_PATH ||
        (GetFileAttributesW(path) & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY)))
        return;
    HANDLE f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING,
                           FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE)
        return;
    char data[16384];
    DWORD got = 0;
    BOOL ok = ReadFile(f, data, sizeof(data) - 1, &got, NULL);
    CloseHandle(f);
    if (!ok)
        return;
    data[got] = 0;
    if (*step == 0 && strstr(data, "SMOKE main fixture minimize B\n")) {
        ShowWindow(windowsQA[1], SW_SHOWMINNOACTIVE);
        traceQa("own test window B minimized=%d", !!IsIconic(windowsQA[1]));
        *step = 1;
    } else if (*step == 1 && strstr(data, "SMOKE main fixture unminimize B\n")) {
        ShowWindow(windowsQA[1], SW_SHOWNOACTIVATE);
        traceQa("own test window B visible again=%d", !IsIconic(windowsQA[1]));
        *step = 2;
    }
}
static BOOL launchQa(int round) {
    numQa(L"DESKSCENE_QA_PASS", round);
    if (GetFileAttributesW(QA_RUN) & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT))
        return FALSE;
    STARTUPINFOW si = {.cb = sizeof(STARTUPINFOW)};
    PROCESS_INFORMATION pi = {0};
    WCHAR cmd[MAX_PATH + 3];
    swprintf(cmd, MAX_PATH + 3, L"\"%ls\"", QA_RUN);
    if (!CreateProcessW(QA_RUN, cmd, NULL, NULL, FALSE, 0, NULL, QA_ROOT, &si, &pi))
        return FALSE;
    CloseHandle(pi.hThread);
    ULONGLONG start = GetTickCount64();
    int step = 0;
    while (WaitForSingleObject(pi.hProcess, 0) == WAIT_TIMEOUT && GetTickCount64() - start < 120000) {
        pumpQa(65);
        if (round == 5)
            checkFixtureLog(&step);
    }
    DWORD code = STILL_ACTIVE;
    GetExitCodeProcess(pi.hProcess, &code);
    CloseHandle(pi.hProcess);
    traceQa("round=%d process exited code=%lu", round, (unsigned long)code);
    pumpQa(975);
    return code == 0;
}
static BOOL screenshotState(WCHAR *wall) {
    return SystemParametersInfoW(SPI_GETDESKWALLPAPER, 1024, wall, 0);
}

static int runQa(HINSTANCE instance) {
    if (GetSystemMetrics(SM_CMONITORS) != 1 || GetSystemMetrics(SM_CXSCREEN) != 1024 ||
        GetSystemMetrics(SM_CYSCREEN) != 768)
        return 13;
    if (GetFileAttributesW(tempResults) != INVALID_FILE_ATTRIBUTES)
        return 14;
    if (!readQa(&original) || pairQa(&original))
        return 15;
    WCHAR wall[1024] = {0}, after[1024] = {0};
    if (!screenshotState(wall))
        return 16;
    IFolderView *v = desktop();
    if (!v)
        return 17;
    HRESULT automatic = IFolderView_GetAutoArrange(v);
    POINT space = {0, 0};
    IFolderView_GetSpacing(v, &space);
    IFolderView_Release(v);
    BOOL safe = desktopSafe(), fixtures = automatic == S_FALSE && safe && original.n < 30;
    traceQa(
        "prepare user icons=aggregate-only auto-arrange-HRESULT=%ld local=%d grid=%ldx%ld eligible=%d",
        (long)automatic, safe, space.x, space.y, fixtures);
    if (fixtures) {
        if (!addMarker(0) || !addMarker(1))
            return 18;
        if (!waitQa(3))
            return 19;
        pumpQa(540);
    }
    if (!readQa(&initial) || !equalQa(&original, &initial, FALSE) ||
        pairQa(&initial) != (fixtures ? 3 : 0))
        return 20;
    numQa(L"DESKSCENE_QA_ICONS", fixtures ? 2 : 0);
    numQa(L"DESKSCENE_QA_PID", GetCurrentProcessId());
    numQa(L"DESKSCENE_QA_SX", space.x);
    numQa(L"DESKSCENE_QA_SY", space.y);
    SetEnvironmentVariableW(L"DESKSCENE_SMOKE_DIR", NULL);
    SetEnvironmentVariableW(L"DESKSCENE_RECOVERY_RUN", L"89f3c286085a41838b6a75536c8dcb61");
    WNDCLASSW wc = {0};
    wc.lpfnWndProc = DefWindowProcW;
    wc.hInstance = instance;
    wc.lpszClassName = L"DeskScene-WindowFixture-71461";
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
    wc.hCursor = LoadCursorW(NULL, IDC_ARROW);
    if (!RegisterClassW(&wc))
        return 21;
    windowsQA[0] = CreateWindowW(wc.lpszClassName, L"DeskScene Restore QA A 71461", WS_OVERLAPPEDWINDOW,
                                 77, 91, 325, 240, NULL, NULL, instance, NULL);
    windowsQA[1] = CreateWindowW(wc.lpszClassName, L"DeskScene Restore QA B 71461", WS_OVERLAPPEDWINDOW,
                                 475, 181, 391, 297, NULL, NULL, instance, NULL);
    if (!windowsQA[0] || !windowsQA[1])
        return 22;
    ShowWindow(windowsQA[0], SW_SHOWNOACTIVATE);
    ShowWindow(windowsQA[1], SW_SHOWMAXIMIZED);
    pumpQa(635);
    Captured base[2], observed[2];
    if (!captureQa(base) || base[0].zoom || !base[1].zoom)
        return 23;
    for (int k = 0; k < 6; k++) {
        if (!launchQa(k))
            return 24 + k;
        if (!captureQa(observed) || !readQa(&now) || !screenshotState(after))
            return 31 + k;
        BOOL wins = compareQa(observed, base), all = equalQa(&now, &initial, TRUE),
             other = equalQa(&now, &original, FALSE), wp = wcscmp(wall, after) == 0;
        traceQa("after exit %d original windows=%d original test icons=%d all pre-existing icons "
                "unchanged=%d wallpaper unchanged=%d maximized B=%d",
                k, wins, all, other, wp, observed[1].zoom);
        if (!other || !wp || pairQa(&now) != (fixtures ? 3 : 0))
            return 35 + k;
        if (k == 1) {
            if (wins || (fixtures && all))
                return 40;
        } else if (!wins || !all)
            return 41 + k;
    }
    return fixtures ? 0 : 60;
}
int WINAPI wWinMain(HINSTANCE instance, HINSTANCE prev, PWSTR args, int show) {
    (void)prev;
    (void)show;
    if (!args || *args != L'\0')
        return 4;
    if (!initPaths() || (GetFileAttributesW(QA_ROOT) & FILE_ATTRIBUTE_REPARSE_POINT))
        return 5;
    report = CreateFileW(QA_LOG, GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL,
                         NULL);
    if (report == INVALID_HANDLE_VALUE)
        return 6;
    SetProcessDPIAware();
    HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    int result = SUCCEEDED(hr) ? runQa(instance) : 7;
    for (int i = 0; i < 2; i++)
        if (windowsQA[i] && IsWindow(windowsQA[i]))
            DestroyWindow(windowsQA[i]);
    clearMarkers();
    if (SUCCEEDED(hr)) {
        BOOL clean = waitQa(0) && equalQa(&original, &now, TRUE);
        traceQa("after removing disposable fixtures original shell layout exact=%d", clean);
        if (!clean && result == 0)
            result = 50;
        CoUninitialize();
    }
    resetQa(&original);
    resetQa(&initial);
    resetQa(&now);
    traceQa("controller status=%d", result);
    CloseHandle(report);
    return result;
}
