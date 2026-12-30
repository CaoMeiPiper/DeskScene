#pragma once
#include <stdint.h>
#include <stddef.h>
typedef struct {
    int32_t x, y, w, h;
} DRect;
typedef struct {
    const char *id;
    int32_t x, y;
} DIcon;
typedef void (*ScreenCb)(void *ctx, const char *uid, const char *name, DRect frame, double scale,
                         int primary);
typedef void (*WindowCb)(void *ctx, const char *id, const char *app, const char *key, const char *title,
                         DRect frame, int maximized, uint64_t instance);
typedef void (*IconCb)(void *ctx, const char *name, int x, int y);

void ds_displays(void *ctx, ScreenCb cb);
int ds_windows(void *ctx, WindowCb cb, int prompt);
int ds_move(const char *id, DRect frame, int maximized, uint64_t instance);
#ifdef __APPLE__
int ds_finder_ready(void);
#endif
int ds_icons(void *ctx, IconCb cb);
int ds_set_icons(const DIcon *icons, size_t count);
int ds_player(int command);
void ds_plane(void *window, DRect frame);
void ds_hit(void *window, const DRect *rects, size_t count, int full);

enum { DS_LOGIN_STATUS, DS_LOGIN_ENABLE, DS_LOGIN_DISABLE, DS_LOGIN_SETTINGS };
enum {
    DS_LOGIN_ERROR = -1,
    DS_LOGIN_OFF,
    DS_LOGIN_ON,
    DS_LOGIN_APPROVAL,
    DS_LOGIN_CONFLICT,
    DS_LOGIN_UNAVAILABLE,
    DS_LOGIN_TOO_LONG
};
int ds_login_item(int action);
#ifdef __APPLE__
void ds_observe_login(void);
int ds_login_launch(void);
#endif
