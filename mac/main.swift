// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
// Folia native host. Local-only, 2026-12-30.
import Cocoa
import WebKit
import Security

let libraryID="org.folia.localworkbench"
let arguments=CommandLine.arguments
let supplied=arguments.firstIndex(of:"--workspace").flatMap{ $0+1<arguments.count ? arguments[$0+1] : nil }
let customRoot=supplied.map{URL(fileURLWithPath:$0,isDirectory:true).standardizedFileURL}
let profile=customRoot?.appendingPathComponent("State") ?? FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent(libraryID)
let workspaceRoot=customRoot?.appendingPathComponent("Library") ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Documents/Folia Local")
// Foundation may shorten /private/tmp to /tmp. Give Node the physical path
// to this already-created workspace so its symlink checks stay strict.
func physicalPath(_ url: URL) throws -> String {
    guard let result = realpath(url.path, nil) else { throw CocoaError(.fileReadUnknown) }
    defer { free(result) }
    return String(cString: result)
}
let port=customRoot == nil ? 20951 : 20952
let origin = "http://127.0.0.1:\(port)"
final class LocalHost: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var page: WKWebView!
    let backend = Process()
    let channel = Pipe()
    let output = Pipe()
    var ticket = ""
    var ready = false
    var closing = false
    var saving = false
    func alert(_ text: String) {
        let a = NSAlert()
        a.messageText = "Folia"
        a.informativeText = text
        a.runModal()
    }
    func installMenu() {
        let bar = NSMenu()
        let root = NSMenuItem()
        bar.addItem(root)
        let menu = NSMenu()
        root.submenu = menu
        menu.addItem(withTitle:"Hide Folia", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        menu.addItem(withTitle:"Quit Folia", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let fileMenu=NSMenu(title:"File"), fileItem=NSMenuItem()
        fileItem.submenu=fileMenu
        bar.addItem(fileItem)
        let save=fileMenu.addItem(withTitle:"Save",action:#selector(saveDocumentNow),keyEquivalent:"s")
        save.target=self
        save.keyEquivalentModifierMask=[.command]
        let edit = NSMenu(title:"Edit")
        let item = NSMenuItem()
        item.submenu = edit
        bar.addItem(item)
        for (title,sel,key) in [("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            edit.addItem(withTitle:title,action:NSSelectorFromString(sel),keyEquivalent:key)
        }
        let win = NSMenu(title:"Window"), wi = NSMenuItem()
        wi.submenu = win
        bar.addItem(wi)
        win.addItem(withTitle:"Minimize",action:#selector(NSWindow.miniaturize(_:)),keyEquivalent:"m")
        let closeTab=win.addItem(withTitle:"Close Tab",action:#selector(closeEditorTab),keyEquivalent:"w")
        closeTab.target=self
        win.addItem(withTitle:"Close Window",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"W")
        for (name,key,sel) in [("New Project Tab","t",#selector(newProject)),("Next Project",">",#selector(nextProject)),("Previous Project","<",#selector(previousProject))] {
            let item=win.addItem(withTitle:name,action:sel,keyEquivalent:key)
            item.target=self
        }
        win.addItem(.separator())
        for (title,action,key) in [("Compact workspace (1280 × 800)",#selector(compact),"1"),("Fit display",#selector(expand),"2"),("Save workspace screenshot locally",#selector(capture),"9")] {
            let entry=win.addItem(withTitle:title, action:action, keyEquivalent:key)
            entry.target=self
            entry.keyEquivalentModifierMask=[.command,.option]
        }
        NSApp.mainMenu = bar
        NSApp.windowsMenu = win
        let open=win.addItem(withTitle:"Open Selected Manuscript", action:#selector(openSelected),keyEquivalent:"o")
        open.target=self
    }
    @objc func saveDocumentNow(){
        guard local(page.url),page.url?.path.hasPrefix("/app/editor/")==true else{return}
        page.evaluateJavaScript("window.dispatchEvent(new Event('folia:save'))")
    }
    @objc func openSelected(){page.evaluateJavaScript("window.dispatchEvent(new Event('desk:open'))")}
    @objc func newProject(){page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('folia:project',{detail:'new'}))")}
    @objc func nextProject(){page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('folia:project',{detail:'next'}))")}
    @objc func previousProject(){page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('folia:project',{detail:'prev'}))")}
    @objc func closeEditorTab(){
        if page.url?.path.hasPrefix("/app/")==true {
            page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('ol:tab',{detail:'close'}))")
        } else {NSApp.terminate(nil)}
    }
    @objc func compact(){
        window.setContentSize(NSSize(width:1280,height:800))
        window.center()
    }
    @objc func expand(){
        if let visible=window.screen?.visibleFrame {window.setFrame(visible,display:true)}
    }
    // Explicit Window menu action. Capture the editor content only, never other apps.
    @objc func capture() {
        let cfg=WKSnapshotConfiguration()
        cfg.snapshotWidth=NSNumber(value:Double(page.bounds.width))
        page.takeSnapshot(with:cfg){ image,err in
            guard let image=image, let tiff=image.tiffRepresentation,let bitmap=NSBitmapImageRep(data:tiff),let png=bitmap.representation(using:.png,properties:[:]) else { self.alert("Could not capture this workspace.");return }
            do {
                let dst=profile.appendingPathComponent("Snapshots")
                try FileManager.default.createDirectory(at:dst,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
                let file=dst.appendingPathComponent("Workspace-\(Int(Date().timeIntervalSince1970*1000)).png")
                try png.write(to:file,options:.atomic)
                self.window.title="Folia — Saved "+file.lastPathComponent
                DispatchQueue.main.asyncAfter(deadline:.now()+2){self.window.title="Folia Local"}
            }catch{self.alert(error.localizedDescription)}
        }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        installMenu()
        let cfg = WKWebViewConfiguration()
        if customRoot != nil {cfg.websiteDataStore = .nonPersistent()}
        cfg.userContentController.add(self,name:"exportFile")
        cfg.userContentController.add(self,name:"reveal")
        cfg.userContentController.add(self,name:"importFolder")
        page = WKWebView(frame:.zero,configuration:cfg)
        page.uiDelegate = self
        page.navigationDelegate = self
        page.allowsBackForwardNavigationGestures = false
        let frame = (NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1340,height:840)).insetBy(dx:14,dy:18)
        window = NSWindow(contentRect:frame,styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title = "Folia Local"
        window.minSize = NSSize(width:950,height:580)
        if customRoot==nil {window.setFrameAutosaveName("Workspace")}
        window.contentView = page
        window.delegate = self
        window.makeKeyAndOrderFront(nil)
        if customRoot==nil {NSApp.activate(ignoringOtherApps:true)}
        do { try launch() } catch { alert(error.localizedDescription); NSApp.terminate(nil) }
    }
    func launch() throws {
        let fm = FileManager.default
        let data=profile
        try fm.createDirectory(at:data,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        if customRoot != nil { try fm.createDirectory(at:workspaceRoot,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700]) }
        let libraryPath = try customRoot == nil ? workspaceRoot.path : physicalPath(workspaceRoot)
        let code = Bundle.main.resourceURL!.appendingPathComponent("app/backend/src/index.js")
        let bin = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("folia-node")
        backend.executableURL = bin
        backend.arguments = [code.path]
        backend.currentDirectoryURL = data
        backend.environment = ["HOME":customRoot==nil ? fm.homeDirectoryForCurrentUser.path : data.path,"TMPDIR":NSTemporaryDirectory(),
          "PATH":"/Library/TeX/texbin:/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin",
          "GIT_CONFIG_GLOBAL":"/dev/null","GIT_CONFIG_NOSYSTEM":"1","GIT_TERMINAL_PROMPT":"0",
          "TEXOWL_HISTORY_AUTHOR_NAME":"Folia","TEXOWL_HISTORY_AUTHOR_EMAIL":"history@folia.invalid",
          "LANG":"en_US.UTF-8","HOST":"127.0.0.1","PORT":String(port),"NODE_ENV":"production","DATA_DIR":data.path,"OPENLEAF_LIBRARY":libraryPath]
        // Only absolute, deliberately supplied executable paths may override discovery.
        // No inherited provider keys or endpoint variables reach the local service.
        if customRoot == nil {
            for name in ["FOLIA_CODEX_BIN","FOLIA_AGY_BIN"] {
                if let bin = ProcessInfo.processInfo.environment[name], bin.hasPrefix("/") {
                    backend.environment?[name] = bin
                }
            }
        }
        backend.standardInput = channel
        backend.standardOutput = output
        backend.standardError = FileHandle.nullDevice
        var bytes = [UInt8](repeating:0,count:32)
        guard SecRandomCopyBytes(kSecRandomDefault,bytes.count,&bytes)==errSecSuccess else { throw CocoaError(.fileReadUnknown) }
        ticket = bytes.map{String(format:"%02x",$0)}.joined()
        backend.terminationHandler = { _ in DispatchQueue.main.async {
            if !self.closing {
                self.alert("The local editor stopped. Check that port \(port) is free and restart Folia.")
                self.ready = false
                NSApp.terminate(nil)
            }
        }}
        try backend.run()
        channel.fileHandleForWriting.write(Data(bytes))
        DispatchQueue.global().async {
            let handle = self.output.fileHandleForReading
            let message = handle.availableData
            if String(decoding:message,as:UTF8.self).hasPrefix("READY") {
                DispatchQueue.main.async {self.loadPage()}
            }
            while !handle.availableData.isEmpty {}
        }
    }
    func loadPage() {
        let url = URL(string:origin + "/app/projects")!
        let cookie = HTTPCookie(properties:[.domain:"127.0.0.1",.path:"/",.name:"olSession",.value:ticket,.discard:"TRUE",.init("HttpOnly"):"TRUE",.sameSitePolicy:"Strict"])!
        page.configuration.websiteDataStore.httpCookieStore.setCookie(cookie) {
            self.ready = true
            self.page.load(URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData))
        }
    }
    func local(_ url:URL?) -> Bool {
        url?.scheme == "http" && url?.host == "127.0.0.1" && url?.port == port && url?.user == nil
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        decisionHandler(local(action.request.url) && action.targetFrame != nil && action.request.url?.path.hasPrefix("/app/") == true ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView, runOpenPanelWith parameters:WKOpenPanelParameters, initiatedByFrame frame:WKFrameInfo, completionHandler:@escaping([URL]?)->Void) {
        guard local(frame.request.url), local(webView.url) else { completionHandler(nil); return }
        let panel=NSOpenPanel()
        panel.directoryURL=workspaceRoot
        panel.allowsMultipleSelection=parameters.allowsMultipleSelection
        panel.canChooseDirectories=parameters.allowsDirectories
        panel.canChooseFiles=true
        panel.beginSheetModal(for:window) { state in completionHandler(state == .OK ? panel.urls : nil) }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame, local(page.url) else {return}
        if message.name=="reveal" {
            guard let path=message.body as? String else{return}
            let url=URL(fileURLWithPath:path).standardizedFileURL.resolvingSymlinksInPath()
            let root=workspaceRoot.standardizedFileURL
            guard (url.path==root.path || url.path.hasPrefix(root.path+"/")),FileManager.default.fileExists(atPath:url.path) else {self.alert("This project folder is missing or outside the current library.");return}
            DispatchQueue.global(qos:.userInitiated).async {
                NSWorkspace.shared.open(url, configuration:NSWorkspace.OpenConfiguration()) { _,failure in
                    if failure != nil { DispatchQueue.main.async {self.alert("Finder could not open this folder. "+url.path)} }
                }
            }
            return
        }
        if message.name=="importFolder" {
            let target=(message.body as? [String:String])?["location"] ?? ""
            let panel=NSOpenPanel()
            panel.directoryURL=workspaceRoot
            panel.canChooseDirectories=true
            panel.canChooseFiles=false
            panel.allowsMultipleSelection=false
            panel.resolvesAliases=false
            panel.prompt="Import a Copy"
            panel.message="Choose a trusted LaTeX project. Its source stays unchanged. Hidden files and links are skipped."
            panel.beginSheetModal(for:window){ state in
                guard state == .OK,let selected=panel.url else{return}
                var request=URLRequest(url:URL(string:origin+"/api/library/copy")!)
                request.httpMethod="POST"
                request.setValue("application/json",forHTTPHeaderField:"Content-Type")
                request.setValue("olSession="+self.ticket,forHTTPHeaderField:"Cookie")
                request.setValue(self.ticket,forHTTPHeaderField:"X-Folia-Native")
                request.setValue("1",forHTTPHeaderField:"X-TexOwl")
                request.httpBody=try? JSONSerialization.data(withJSONObject:["source":selected.path,"location":target])
                let cfg=URLSessionConfiguration.ephemeral
                cfg.connectionProxyDictionary=[:]
                let session=URLSession(configuration:cfg)
                session.dataTask(with:request){ data,response,error in
                    let obj=data.flatMap{try? JSONSerialization.jsonObject(with:$0)} as? [String:Any]
                    let imported=obj?["data"] as? [String:Any]
                    let count=((obj?["skipped"] as? [Any])?.count ?? 0) + (obj?["otherFiles"] as? Int ?? 0)
                    DispatchQueue.main.async {
                        guard let id=imported?["id"] as? String, UUID(uuidString:id) != nil else{
                            self.alert(obj?["message"] as? String ?? "Folder import failed.");return
                        }
                        if count>0 {self.alert("Imported a copy. Skipped "+String(count)+" unsupported or excluded files. The source folder remains unchanged.")}
                        if self.page.url?.path.hasPrefix("/app/editor/") == false {
                            self.page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('folia:imported',{detail:'"+id+"'}))")
                        }
                    }
                }.resume()
                session.finishTasksAndInvalidate()
            }
            return
        }
        let payload=message.body as? [String:String]
        guard let path=payload?["path"] ?? (message.body as? String),
              path.hasPrefix("/api/projects/"),let url=URL(string:origin+path),local(url) else{return}
        let panel = NSSavePanel()
        let ext = url.path.hasSuffix("/zip") || url.path.hasSuffix("/download") ? "zip" : "pdf"
        let prohibited=CharacterSet(charactersIn:"/\\:*?\"<>|").union(.controlCharacters)
        let rawName=(payload?["name"] ?? "Folia").precomposedStringWithCanonicalMapping
        var stem=rawName.components(separatedBy:prohibited).joined(separator:"-").trimmingCharacters(in:.whitespacesAndNewlines.union(CharacterSet(charactersIn:".")))
        if stem.lowercased().hasSuffix("."+ext){stem=String(stem.dropLast(ext.count+1))}
        while stem.utf8.count>220{stem.removeLast()}
        if stem.isEmpty{stem="Folia"}
        panel.isExtensionHidden=false
        panel.directoryURL=workspaceRoot
        panel.nameFieldStringValue = url.path.contains("/files/") ? url.lastPathComponent : stem+"."+ext
        panel.canCreateDirectories = true
        panel.beginSheetModal(for:window) { result in
            guard result == .OK,let dest=panel.url else{return}
            let resolved=dest.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL
            if resolved.path.lowercased().hasPrefix(workspaceRoot.path.lowercased()+"/") {
                let rest=resolved.path.dropFirst(workspaceRoot.path.count+1).split(separator:"/")
                if rest.contains(where:{$0.hasPrefix(".") || ["foliasource","trash","node_modules","$recycle.bin"].contains($0.lowercased())}) {
                    self.alert("Choose a document folder outside reserved directories.");return
                }
            }
            var request = URLRequest(url:url)
            request.setValue("olSession="+self.ticket,forHTTPHeaderField:"Cookie")
            request.setValue("1",forHTTPHeaderField:"X-TexOwl")
            let config=URLSessionConfiguration.ephemeral
            config.connectionProxyDictionary=[:]
            let session=URLSession(configuration:config)
            session.downloadTask(with:request) { temp,response,error in
                do {
                    guard let file=temp,(response as? HTTPURLResponse)?.statusCode==200 else { throw error ?? CocoaError(.fileReadUnknown) }
                    let fm=FileManager.default
                    if fm.fileExists(atPath:dest.path) {
                        _ = try fm.replaceItemAt(dest,withItemAt:file)
                    } else { try fm.moveItem(at:file,to:dest) }
                } catch {
                    DispatchQueue.main.async {self.alert("Export failed. "+error.localizedDescription)}
                }
            }.resume()
            session.finishTasksAndInvalidate()
        }
    }
    func windowShouldClose(_ sender:NSWindow)->Bool {NSApp.terminate(nil);return false}
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if !ready || closing {return .terminateNow}
        if saving {return .terminateCancel}
        saving=true
        page.callAsyncJavaScript("await window.texowlBeforeUpdate?.(); return !window.openLeafPending?.();", arguments:[:], in:nil,in:.page) { result in
            self.saving=false
            if case .success(let ok) = result, ok as? Bool == true {
                self.closing=true
                sender.reply(toApplicationShouldTerminate:true)
            } else {
                self.alert("Please check unsaved changes before quitting.")
                sender.reply(toApplicationShouldTerminate:false)
            }
        }
        return .terminateLater
    }
    func applicationWillTerminate(_ notification:Notification) {
        closing=true
        channel.fileHandleForWriting.closeFile()
        if backend.isRunning {
            // Closing stdin lets the worker stop its own TeX process groups.
            for _ in 0..<20 where backend.isRunning { Thread.sleep(forTimeInterval:0.025) }
            if backend.isRunning { backend.terminate() }
        }
    }
}
let application=NSApplication.shared
let delegate=LocalHost()
application.setActivationPolicy(.regular)
application.delegate=delegate
application.run()
