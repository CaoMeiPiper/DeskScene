#import <Cocoa/Cocoa.h>
#import <ServiceManagement/ServiceManagement.h>
#import <Carbon/Carbon.h>
#import <ApplicationServices/ApplicationServices.h>
#import <CoreGraphics/CoreGraphics.h>
#import <objc/runtime.h>
#import "bridge.h"

static NSString *utf(const char *s) {
    return [NSString stringWithUTF8String:s ?: ""] ?: @"";
}
static const char *str(NSString *s) {
    return s.UTF8String ?: "";
}
static NSRect screenRect(NSRect frame) {
    return NSMakeRect(frame.origin.x, NSMaxY(NSScreen.screens.firstObject.frame) - NSMaxY(frame),
                      frame.size.width, frame.size.height);
}
void ds_displays(void *ctx, ScreenCb cb) {
    @autoreleasepool {
        for (NSScreen *s in NSScreen.screens) {
            BOOL main = s == NSScreen.screens.firstObject;
            NSNumber *num = s.deviceDescription[@"NSScreenNumber"];
            CFUUIDRef uuid = CGDisplayCreateUUIDFromDisplayID(num.unsignedIntValue);
            NSString *identifier =
                uuid ? CFBridgingRelease(CFUUIDCreateString(NULL, uuid)) : num.stringValue;
            if (uuid)
                CFRelease(uuid);
            NSRect r = screenRect(s.visibleFrame);
            DRect d = {(int)r.origin.x, (int)r.origin.y, (int)r.size.width, (int)r.size.height};
            cb(ctx, main ? "main" : str(identifier), str(s.localizedName), d, 1, main);
        }
    }
}

static id attribute(AXUIElementRef e, CFStringRef key) {
    CFTypeRef val = NULL;
    if (AXUIElementCopyAttributeValue(e, key, &val) != kAXErrorSuccess)
        return nil;
    return CFBridgingRelease(val);
}
static BOOL dimensions(AXUIElementRef win, DRect *rect) {
    CGPoint p;
    CGSize s;
    id pos = attribute(win, kAXPositionAttribute);
    id size = attribute(win, kAXSizeAttribute);
    if (!pos || !size || !AXValueGetValue((__bridge AXValueRef)pos, kAXValueCGPointType, &p) ||
        !AXValueGetValue((__bridge AXValueRef)size, kAXValueCGSizeType, &s))
        return NO;
    *rect = (DRect){(int)llround(p.x), (int)llround(p.y), (int)llround(s.width), (int)llround(s.height)};
    return YES;
}
static NSArray *axWindows(pid_t pid) {
    AXUIElementRef app = AXUIElementCreateApplication(pid);
    if (!app)
        return @[];
    AXUIElementSetMessagingTimeout(app, 0.35f);
    NSArray *list = attribute(app, kAXWindowsAttribute);
    CFRelease(app);
    return [list isKindOfClass:NSArray.class] ? list : @[];
}
static NSString *handleFor(pid_t pid, AXUIElementRef win) {
    return [NSString stringWithFormat:@"%d:%lu", pid, (unsigned long)CFHash(win)];
}
static uint64_t processStart(NSRunningApplication *app) {
    NSDate *start = app.launchDate;
    return start ? (uint64_t)llround(start.timeIntervalSince1970 * 1000.0) : 0;
}
int ds_windows(void *ctx, WindowCb cb, int prompt) {
    @autoreleasepool {
        if (!AXIsProcessTrusted()) {
            if (prompt)
                AXIsProcessTrustedWithOptions(
                    (__bridge CFDictionaryRef)
                        @{(__bridge NSString *)kAXTrustedCheckOptionPrompt : @YES});
            return -2;
        }
        for (NSRunningApplication *app in NSWorkspace.sharedWorkspace.runningApplications) {
            if (app.processIdentifier == getpid() ||
                app.activationPolicy != NSApplicationActivationPolicyRegular || app.hidden)
                continue;
            pid_t pid = app.processIdentifier;
            for (id obj in axWindows(pid)) {
                AXUIElementRef w = (__bridge AXUIElementRef)obj;
                if ([attribute(w, kAXMinimizedAttribute) boolValue] ||
                    [attribute(w, CFSTR("AXFullScreen")) boolValue])
                    continue;
                NSString *role = attribute(w, kAXSubroleAttribute);
                if (role && ![role isEqualToString:(__bridge NSString *)kAXStandardWindowSubrole])
                    continue;
                DRect r;
                if (!dimensions(w, &r) || r.w < 100 || r.h < 75)
                    continue;
                NSString *title = attribute(w, kAXTitleAttribute);
                cb(ctx, str(handleFor(pid, w)), str(app.localizedName),
                   str(app.bundleIdentifier ?: app.localizedName), str(title), r, 0, processStart(app));
            }
        }
        return 0;
    }
}
int ds_move(const char *identifier, DRect d, int maximized, uint64_t instance) {
    (void)maximized;
    @autoreleasepool {
        if (!AXIsProcessTrusted())
            return -2;
        NSString *handle = utf(identifier);
        pid_t pid = (pid_t)handle.integerValue;
        if (pid == getpid() || pid <= 0 ||
            (instance && processStart([NSRunningApplication
                             runningApplicationWithProcessIdentifier:pid]) != instance))
            return -1;
        for (id obj in axWindows(pid)) {
            AXUIElementRef win = (__bridge AXUIElementRef)obj;
            if (![handleFor(pid, win) isEqualToString:handle])
                continue;
            if ([attribute(win, CFSTR("AXFullScreen")) boolValue] ||
                [attribute(win, kAXMinimizedAttribute) boolValue])
                return -1;
            CGPoint p = CGPointMake(d.x, d.y);
            CGSize s = CGSizeMake(d.w, d.h);
            AXValueRef pos = AXValueCreate(kAXValueCGPointType, &p);
            AXValueRef size = AXValueCreate(kAXValueCGSizeType, &s);
            AXUIElementSetAttributeValue(win, kAXSizeAttribute, size);
            AXError a = AXUIElementSetAttributeValue(win, kAXPositionAttribute, pos);
            AXError b = AXUIElementSetAttributeValue(win, kAXSizeAttribute, size);
            CFRelease(pos);
            CFRelease(size);
            return a == kAXErrorSuccess && b == kAXErrorSuccess ? 0 : -1;
        }
        return -1;
    }
}

// Pass file names as Apple Event descriptors. File names are never interpolated into code.
static NSAppleEventDescriptor *runScript(NSString *body, NSAppleEventDescriptor *rows) {
    NSAppleScript *script = [[NSAppleScript alloc] initWithSource:body];
    NSDictionary *error = nil;
    if (!rows)
        return [script executeAndReturnError:&error];
    NSAppleEventDescriptor *event = [NSAppleEventDescriptor
        appleEventWithEventClass:kASAppleScriptSuite
                         eventID:kASSubroutineEvent
                targetDescriptor:[NSAppleEventDescriptor currentProcessDescriptor]
                        returnID:kAutoGenerateReturnID
                   transactionID:kAnyTransactionID];
    [event setParamDescriptor:[NSAppleEventDescriptor descriptorWithString:@"arrange"]
                   forKeyword:keyASSubroutineName];
    NSAppleEventDescriptor *params = [NSAppleEventDescriptor listDescriptor];
    [params insertDescriptor:rows atIndex:1];
    [event setParamDescriptor:params forKeyword:keyDirectObject];
    return [script executeAppleEvent:event error:&error];
}
// The automatic first backup and a background quit must never request consent.
int ds_finder_ready(void) {
    @autoreleasepool {
        NSRunningApplication *finder =
            [NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.finder"]
                .firstObject;
        if (!finder)
            return 0;
        NSAppleEventDescriptor *target =
            [NSAppleEventDescriptor descriptorWithProcessIdentifier:finder.processIdentifier];
        return target && AEDeterminePermissionToAutomateTarget(target.aeDesc, typeWildCard, typeWildCard,
                                                               false) == noErr;
    }
}
int ds_icons(void *ctx, IconCb cb) {
    @autoreleasepool {
        NSString *script = @"tell application \"Finder\"\n"
                            "set outputRows to {}\n"
                            "repeat with f in (get every item of desktop)\n"
                            "try\n"
                            "set pt to desktop position of f\n"
                            "set end of outputRows to {(name of f) as text, (item 1 of pt) as integer, "
                            "(item 2 of pt) as integer}\n"
                            "end try\nend repeat\nreturn outputRows\nend tell";
        NSAppleEventDescriptor *rows = runScript(script, nil);
        if (!rows)
            return -2;
        for (NSInteger i = 1; i <= rows.numberOfItems; i++) {
            NSAppleEventDescriptor *row = [rows descriptorAtIndex:i];
            NSString *name = [row descriptorAtIndex:1].stringValue;
            if (name.length)
                cb(ctx, str(name), [row descriptorAtIndex:2].int32Value,
                   [row descriptorAtIndex:3].int32Value);
        }
        return 0;
    }
}
int ds_set_icons(const DIcon *icons, size_t count) {
    @autoreleasepool {
        NSAppleEventDescriptor *rows = [NSAppleEventDescriptor listDescriptor];
        for (size_t i = 0; i < count; i++) {
            NSAppleEventDescriptor *row = [NSAppleEventDescriptor listDescriptor];
            [row insertDescriptor:[NSAppleEventDescriptor descriptorWithString:utf(icons[i].id)]
                          atIndex:1];
            [row insertDescriptor:[NSAppleEventDescriptor descriptorWithInt32:icons[i].x] atIndex:2];
            [row insertDescriptor:[NSAppleEventDescriptor descriptorWithInt32:icons[i].y] atIndex:3];
            [rows insertDescriptor:row atIndex:(NSInteger)i + 1];
        }
        NSString *script = @"on arrange(theRows)\n"
                            "set completed to 0\n"
                            "repeat with aRow in theRows\n"
                            "set fileLabel to item 1 of aRow\n"
                            "set xx to item 2 of aRow\nset yy to item 3 of aRow\n"
                            "try\ntell application \"Finder\"\n"
                            "set f to item fileLabel of desktop\n"
                            "set desktop position of f to {xx, yy}\n"
                            "set newPos to desktop position of f\n"
                            "if ((item 1 of newPos) - xx) < 14 and ((item 1 of newPos) - xx) > -14 and "
                            "((item 2 of newPos) - yy) < 14 and ((item 2 of newPos) - yy) > -14 then "
                            "set completed to completed + 1\n"
                            "end tell\nend try\nend repeat\nreturn completed\nend arrange";
        NSAppleEventDescriptor *value = runScript(script, rows);
        return value ? value.int32Value : -2;
    }
}
int ds_player(int cmd) {
    @autoreleasepool {
        NSString *action = cmd < 0 ? @"previous track" : cmd > 0 ? @"next track" : @"playpause";
        NSString *name = nil;
        if ([NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.spotify.client"].count)
            name = @"Spotify";
        else if ([NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.Music"].count)
            name = @"Music";
        if (!name)
            return -1;
        return runScript(
                   [NSString stringWithFormat:@"tell application \"%@\" to %@\nreturn 1", name, action],
                   nil)
                   ? 0
                   : -2;
    }
}

@interface DSHitTracker : NSObject
@property (weak) NSWindow *window;
@property (strong) NSTimer *timer;
@property (copy) NSArray<NSValue *> *boxes;
@property BOOL full;
@end
@implementation DSHitTracker
- (void)update {
    NSWindow *w = self.window;
    if (!w || !w.visible || self.full || (!w.ignoresMouseEvents && NSEvent.pressedMouseButtons))
        return;
    NSPoint p = [w mouseLocationOutsideOfEventStream];
    p.y = NSHeight(w.frame) - p.y;
    BOOL interactive = NO;
    for (NSValue *value in self.boxes) {
        if (NSPointInRect(p, value.rectValue)) {
            interactive = YES;
            break;
        }
    }
    if (w.ignoresMouseEvents == interactive)
        w.ignoresMouseEvents = !interactive;
}
- (void)dealloc {
    [_timer invalidate];
}
@end
static char trackerKey;
void ds_plane(void *window, DRect frame) {
    NSWindow *w = (__bridge NSWindow *)window;
    w.hasShadow = NO;
    w.opaque = NO;
    w.backgroundColor = NSColor.clearColor;
    w.hidesOnDeactivate = NO;
    w.excludedFromWindowsMenu = YES;
    w.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces |
                           NSWindowCollectionBehaviorStationary | NSWindowCollectionBehaviorIgnoresCycle;
    w.level = CGWindowLevelForKey(kCGDesktopIconWindowLevelKey) + 1;
    [w setFrame:screenRect(NSMakeRect(frame.x, frame.y, frame.w, frame.h)) display:YES];
    [w orderFrontRegardless];
}
void ds_hit(void *window, const DRect *rects, size_t count, int full) {
    NSWindow *w = (__bridge NSWindow *)window;
    DSHitTracker *tracker = objc_getAssociatedObject(w, &trackerKey);
    if (!tracker) {
        tracker = [DSHitTracker new];
        tracker.window = w;
        objc_setAssociatedObject(w, &trackerKey, tracker, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    }
    tracker.full = full;
    NSMutableArray *boxes = [NSMutableArray new];
    for (size_t i = 0; i < count; i++) {
        DRect b = rects[i];
        [boxes addObject:[NSValue valueWithRect:NSMakeRect(b.x, b.y, b.w, b.h)]];
    }
    tracker.boxes = boxes;
    if (full || count == 0) {
        [tracker.timer invalidate];
        tracker.timer = nil;
        w.ignoresMouseEvents = !full;
    } else {
        [tracker update];
        if (!tracker.timer) {
            __weak DSHitTracker *weak = tracker;
            tracker.timer = [NSTimer scheduledTimerWithTimeInterval:.04
                                                            repeats:YES
                                                              block:^(NSTimer *unused) {
                                                                (void)unused;
                                                                [weak update];
                                                              }];
            tracker.timer.tolerance = .008;
        }
    }
}

int ds_app_icon(const char *name, unsigned char *out) {
    @autoreleasepool {
        NSImage *icon = [NSWorkspace.sharedWorkspace iconForFile:utf(name)];
        if (!icon)
            return 0;
        CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB();
        CGContextRef ctx = CGBitmapContextCreate(
            out, 96, 96, 8, 96 * 4, space, kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
        CGColorSpaceRelease(space);
        if (!ctx)
            return 0;
        CGImageRef img = [icon CGImageForProposedRect:NULL context:nil hints:nil];
        if (img)
            CGContextDrawImage(ctx, CGRectMake(0, 0, 96, 96), img);
        CGContextRelease(ctx);
        return img ? 1 : 0;
    }
}

/* Capture the launch event while AppKit delivers it. By the time the web
 * application has loaded, currentAppleEvent may already refer to a click. */
static BOOL openedAtLogin = NO;
void ds_observe_login(void) {
    @autoreleasepool {
        [NSNotificationCenter.defaultCenter
            addObserverForName:NSApplicationDidFinishLaunchingNotification
                        object:nil
                         queue:nil
                    usingBlock:^(NSNotification *notification) {
                      (void)notification;
                      NSAppleEventDescriptor *event =
                          NSAppleEventManager.sharedAppleEventManager.currentAppleEvent;
                      if (event.eventID == kAEOpenApplication)
                          openedAtLogin =
                              [event paramDescriptorForKeyword:keyAEPropData].enumCodeValue ==
                              keyAELaunchedAsLogInItem;
                    }];
    }
}
int ds_login_launch(void) {
    return openedAtLogin ? 1 : 0;
}
int ds_login_item(int action) {
#ifdef DESKSCENE_SMOKE
    return DS_LOGIN_UNAVAILABLE;
#else
    @autoreleasepool {
        if (@available(macOS 13.0, *)) {
            if (action == DS_LOGIN_SETTINGS) {
                [SMAppService openSystemSettingsLoginItems];
                return DS_LOGIN_OFF;
            }
            if (![NSBundle.mainBundle.bundleURL.pathExtension.lowercaseString isEqualToString:@"app"])
                return DS_LOGIN_UNAVAILABLE;
            SMAppService *item = SMAppService.mainAppService;
            NSError *failure = nil;
            if (action == DS_LOGIN_ENABLE && item.status == SMAppServiceStatusNotRegistered) {
                if (![item registerAndReturnError:&failure] &&
                    item.status != SMAppServiceStatusRequiresApproval)
                    return DS_LOGIN_ERROR;
            } else if (action == DS_LOGIN_DISABLE &&
                       (item.status == SMAppServiceStatusEnabled ||
                        item.status == SMAppServiceStatusRequiresApproval)) {
                if (![item unregisterAndReturnError:&failure])
                    return DS_LOGIN_ERROR;
            }
            switch (item.status) {
            case SMAppServiceStatusEnabled:
                return DS_LOGIN_ON;
            case SMAppServiceStatusRequiresApproval:
                return DS_LOGIN_APPROVAL;
            case SMAppServiceStatusNotRegistered:
                return DS_LOGIN_OFF;
            default:
                return DS_LOGIN_UNAVAILABLE;
            }
        }
        return DS_LOGIN_UNAVAILABLE;
    }
#endif
}
