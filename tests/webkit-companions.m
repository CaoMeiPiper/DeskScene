// macOS smoke test of the standalone preview, in the same WebKit engine as
// the desktop frontend. No window is created or ordered in front of the user.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

static BOOL waitFor(BOOL (^condition)(void), double seconds) {
    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:seconds];
    while (!condition() && deadline.timeIntervalSinceNow > 0)
        @autoreleasepool {
            [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.04]];
        }
    return condition();
}
static id js(WKWebView *view, NSString *source) {
    __block BOOL finished = NO;
    __block id result = nil;
    [view evaluateJavaScript:source completionHandler:^(id value, NSError *error) {
        if (error)
            fprintf(stderr,"WebKit: %s\n",error.localizedDescription.UTF8String);
        else
            result = value;
        finished = YES;
    }];
    if (!waitFor(^BOOL{ return finished; },6)) return nil;
    return result;
}
static BOOL verify(WKWebView *v, NSString *test, const char *label) {
    if (![js(v,test) isEqual:@(YES)]) {
        fprintf(stderr,"FAILED: %s\n",label);
        return NO;
    }
    printf("PASS %s\n",label);
    return YES;
}
int main(void) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        if (NSApp.activationPolicy!=NSApplicationActivationPolicyProhibited)
            [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
        if (NSApp.activationPolicy!=NSApplicationActivationPolicyProhibited) {
            fputs("Offscreen-only launch unavailable\n",stderr);
            return 1;
        }
        WKWebViewConfiguration *c = [WKWebViewConfiguration new];
        c.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
        WKWebView *v = [[WKWebView alloc] initWithFrame:NSMakeRect(0,0,1440,900) configuration:c];
        NSURL *url = [NSURL fileURLWithPath:@"dist/DeskScene.html"];
        if (![NSFileManager.defaultManager fileExistsAtPath:url.path]) return 2;
        [v loadFileURL:url allowingReadAccessToURL:url];
        if (!waitFor(^BOOL{ return !v.loading && v.URL != nil; },12)) return 3;
        if (!waitFor(^BOOL{
            return [js(v,@"!!document.querySelector('[title=\"桌面宠物\"]')") isEqual:@(YES)];
        },6)) return 4;
        js(v,@"window.one = s=>document.querySelector(s);window.all=s=>[...document.querySelectorAll(s)];"
              "window.tap=s=>one(s).click();tap('[title=\"桌面宠物\"]')");
        if (!verify(v,@"all('.pet-model .friend-art').length===3 && all('.pet-model').every(b=>b.clientWidth>40)",
            "three original figures in the workbench")) return 5;
        js(v,@"tap('.pet-tools .btn')");
        if (!verify(v,@"all('.box-panel').length===6 && all('.companion').length===3 && all('.companion').every(n=>n.clientWidth>90)",
            "six widgets and three companions")) return 6;
        js(v,@"tap('[data-pet=\"cat\"] button')");
        if (!verify(v,@"!!one('.friend-cat.pose-happy')","tap response")) return 7;
        js(v,@"tap('.type-pomodoro .play')");
        if (!verify(v,@"all('.companions [data-mood=\"sleep\"]').length===3","focus timer puts everyone to sleep")) return 8;
        js(v,@"tap('.type-pomodoro button[title=\"重置\"]')");
        if (!verify(v,@"!one('.companions .pose-sleep') && one('.timer').textContent.includes('25:00')","timer reset")) return 9;
        NSMutableSet *themes=[NSMutableSet new];
        for(int i=0;i<11;i++){
            js(v,[NSString stringWithFormat:@"all('.quick-themes button')[%d].click()",i]);
            NSString *art=js(v,@"one('.companion .friend-art').dataset.charm");
            if (![art isKindOfClass:NSString.class]) return 10;
            [themes addObject:art];
            if (![js(v,@"all('.companions .friend-art').every(n=>n.dataset.charm===one('.companions .friend-art').dataset.charm)") isEqual:@(YES)])
                return 11;
            if([art isEqualToString:@"pixel"]&&![js(v,@"all('.companions .paint-pixel').length===3") isEqual:@(YES)])return 12;
        }
        if(themes.count!=11)return 13;
        puts("PASS eleven costume palettes");
        if(!verify(v,@"!one('.notice.err') && all('.desktop-canvas .pet-touch').length===3","no frontend error"))return 14;
        // A detached WebView never receives compositor ticks. Feed frame
        // timestamps to its rAF callbacks without creating a desktop window.
        js(v,@"window.framesForTest=new Map();window.frameId=0;window.testTime=performance.now();"
            "window.requestAnimationFrame=fn=>{framesForTest.set(++frameId,fn);return frameId};"
            "window.cancelAnimationFrame=id=>framesForTest.delete(id);"
            "window.advance=dt=>{testTime+=dt;let q=[...framesForTest.values()];framesForTest.clear();q.forEach(f=>f(testTime))};"
            "Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});"
            "document.dispatchEvent(new Event('visibilitychange'));tap('[title=\"桌面宠物\"]')");
        js(v,@"tap('.stroll-action')");
        if(!verify(v,@"one('.companions')?.dataset.trip==='notice'","preview a stroll")) return 16;
        NSMutableSet *stages=[NSMutableSet new];
        BOOL mark=NO;
        for(int i=0;i<195;++i) {
            js(v,@"advance(72)");
            NSString *stage=js(v,@"one('.companions').dataset.trip || 'home'");
            if(![stage isKindOfClass:NSString.class])return 17;
            [stages addObject:stage];
            if([stage isEqualToString:@"meet"] && !mark)
                mark=[js(v,@"!!one('.meeting-mark[data-kind=nuzzle]')") isEqual:@(YES)];
            if([stage isEqualToString:@"home"])break;
        }
        if(!mark || ![[NSSet setWithArray:@[@"walk",@"launch",@"leap",@"settle",@"meet",@"turn",@"home"]] isSubsetOfSet:stages]) {
            NSLog(@"Missing steps: %@, mark %d",stages,mark);return 18;
        }
        puts("PASS walk, takeoff, landing, meeting, return on detached WebKit with simulated frames");
        if(v.window!=nil || NSApp.active)return 15;
        puts("PASS offscreen WebKit");
        return 0;
    }
}
