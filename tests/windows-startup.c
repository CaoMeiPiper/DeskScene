// Launch only the sibling smoke runner. Create a NEW QA database, reuse that
// same database over six starts, and never invoke an installed application.
// Usage: place start-cycle.exe and the VITE_STARTUP_QA runner in a fresh
// %TEMP%\dsaccept141-qa\startup-arm64 (or startup-x64) directory.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>
#include <string.h>
#include <stdio.h>
static WCHAR home[MAX_PATH], program[MAX_PATH], proof[MAX_PATH];
static HANDLE logFile;
static BOOL init(void) {
    WCHAR temp[MAX_PATH], expected[MAX_PATH], exe[MAX_PATH];
    DWORD n = GetTempPathW(MAX_PATH, temp), m = GetModuleFileNameW(NULL, exe, MAX_PATH);
    if (!n || n > MAX_PATH - 110 || !m || m >= MAX_PATH)
        return FALSE;
    BOOL ok = FALSE;
    const WCHAR *arch[] = {L"arm64", L"x64"};
    for (int j = 0; j < 2; j++) {
        swprintf(expected, MAX_PATH, L"%lsdsaccept141-qa\\startup-%ls\\start-cycle.exe", temp, arch[j]);
        if (!_wcsicmp(exe, expected))
            ok = TRUE;
    }
    if (!ok)
        return FALSE;
    *wcsrchr(exe, L'\\') = 0;
    wcscpy(home, exe);
    if (GetFileAttributesW(home) & FILE_ATTRIBUTE_REPARSE_POINT)
        return FALSE;
    swprintf(program, MAX_PATH, L"%ls\\probe.exe", home);
    DWORD attr = GetFileAttributesW(program);
    if (attr == INVALID_FILE_ATTRIBUTES ||
        attr & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY))
        return FALSE;
    swprintf(proof, MAX_PATH, L"%ls\\QA-results\\81387745113947f78ab3c7cb4721a61d", home);
    if (GetFileAttributesW(proof) != INVALID_FILE_ATTRIBUTES)
        return FALSE;
    wcscat(proof, L"\\results.log");
    WCHAR log[MAX_PATH];
    swprintf(log, MAX_PATH, L"%ls\\start-cycle.log", home);
    logFile =
        CreateFileW(log, GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (logFile == INVALID_HANDLE_VALUE)
        return FALSE;
    SetEnvironmentVariableW(L"DESKSCENE_SMOKE_DIR", NULL);
    return SetEnvironmentVariableW(L"DESKSCENE_RECOVERY_RUN", L"81387745113947f78ab3c7cb4721a61d");
}
static void report(int pass, int kind, DWORD result) {
    char row[100];
    DWORD written;
    int n =
        snprintf(row, sizeof(row), "phase=%d child=%d code=%lu\n", pass, kind, (unsigned long)result);
    if (n > 0 && n < (int)sizeof(row)) {
        WriteFile(logFile, row, (DWORD)n, &written, NULL);
        FlushFileBuffers(logFile);
    }
}
static BOOL contains(const char *message) {
    HANDLE h = CreateFileW(proof, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                           NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h == INVALID_HANDLE_VALUE)
        return FALSE;
    char buf[12288];
    DWORD n = 0;
    BOOL ok = ReadFile(h, buf, sizeof(buf) - 1, &n, NULL);
    CloseHandle(h);
    buf[n] = 0;
    return ok && !strstr(buf, "FAIL") && strstr(buf, message) != NULL;
}
static HANDLE start(BOOL login) {
    STARTUPINFOW si = {.cb = sizeof(si)};
    PROCESS_INFORMATION pi = {0};
    WCHAR cmd[MAX_PATH + 18];
    swprintf(cmd, MAX_PATH + 18, L"\"%ls\"%ls", program, login ? L" --login" : L"");
    if (!CreateProcessW(program, cmd, NULL, NULL, FALSE, 0, NULL, home, &si, &pi))
        return NULL;
    CloseHandle(pi.hThread);
    return pi.hProcess;
}
static BOOL finish(HANDLE proc, int phase, int duplicate, DWORD timeout) {
    if (!proc)
        return FALSE;
    DWORD status = STILL_ACTIVE;
    WaitForSingleObject(proc, timeout);
    BOOL ok = GetExitCodeProcess(proc, &status);
    CloseHandle(proc);
    report(phase, duplicate, status);
    return ok && status == 0;
}
static BOOL awaitMessage(const char *message, HANDLE child) {
    for (int i = 0; i < 250; i++) {
        if (contains(message))
            return TRUE;
        if (WaitForSingleObject(child, 70) != WAIT_TIMEOUT)
            break;
    }
    return FALSE;
}
static int run(void) {
    for (int pass = 30; pass <= 35; pass++) {
        WCHAR num[8];
        swprintf(num, 8, L"%d", pass);
        if (!SetEnvironmentVariableW(L"DESKSCENE_QA_PASS", num))
            return 18;
        HANDLE proc = start(pass >= 31 && pass <= 34);
        if (!proc)
            return 19;
        BOOL repeat = TRUE;
        if (pass == 31) {
            repeat = awaitMessage("cold pinned scene hidden, duplicate login permitted", proc) &&
                     finish(start(TRUE), pass, 1, 10000) &&
                     awaitMessage("cold duplicate kept hidden, manual launch permitted", proc) &&
                     finish(start(FALSE), pass, 2, 10000);
        }
        if (!finish(proc, pass, 0, 100000) || !repeat)
            return pass;
        char token[60];
        snprintf(token, sizeof(token), "SMOKE main PASS cold %d", pass);
        if (!contains(token))
            return pass + 10;
        Sleep(600);
    }
    return 0;
}
int WINAPI wWinMain(HINSTANCE i, HINSTANCE p, PWSTR args, int show) {
    if (!args || *args || !init())
        return 9;
    int result = run();
    report(36, 0, (DWORD)result);
    CloseHandle(logFile);
    return result;
}
