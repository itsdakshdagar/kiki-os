// KIKI OS for Mac. macOS already contains the web engine, so this app is only the frame around it.
// What the app may do is decided in core.js and risk.js. This file only carries out small actions.
import AppKit
import ApplicationServices
import AVFoundation
import Carbon.HIToolbox
import JavaScriptCore
import Network
import ServiceManagement
import WebKit

struct Fail: LocalizedError {
    let why: String
    init(_ why: String) { self.why = why }
    var errorDescription: String? { return why }
}

typealias Fields = [String: Any]
let appName = "KIKI OS"
let site: String = (Bundle.main.object(forInfoDictionaryKey: "KikiSite") as? String) ?? ""

func part(_ name: String) -> Data? {
    guard let folder = Bundle.main.resourceURL else { return nil }
    return try? Data(contentsOf: folder.appendingPathComponent("parts").appendingPathComponent(name))
}
func text(_ name: String) -> String { return String(data: part(name) ?? Data(), encoding: .utf8) ?? "" }
/// JSON is also safe to hand to a page as a value. Nothing is ever pasted in as code.
func json(_ value: Any?) -> String {
    guard let v = value, let d = try? JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]) else { return "null" }
    return String(data: d, encoding: .utf8) ?? "null"
}
func parse(_ s: String) -> Any? { return try? JSONSerialization.jsonObject(with: Data(s.utf8), options: [.fragmentsAllowed]) }
func isMine(_ url: URL?) -> Bool {
    guard let u = url, let s = URL(string: site), let host = s.host else { return false }
    return u.scheme == "https" && u.host == host && u.port == nil
}
func openURL(_ url: URL?) {
    guard let u = url, u.scheme == "https", u.user == nil else { return }
    NSWorkspace.shared.open(u)
}

/// The app's own small pages come from inside the app, never from the internet.
final class Parts: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url ?? URL(string: "kiki://localhost/")!
        let name = url.lastPathComponent
        let ok = name.range(of: "^[a-z-]+\\.(html|js|ttf)$", options: .regularExpression) != nil
        let data = ok ? part(name) : nil
        let kind = name.hasSuffix(".html") ? "text/html; charset=utf-8" : name.hasSuffix(".ttf") ? "font/ttf" : "text/javascript; charset=utf-8"
        let head = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": kind])!
        task.didReceive(head)
        task.didReceive(data ?? Data())
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// A clear window above everything that never takes the keyboard. Clicks fall through unless it says otherwise.
final class Clear: NSPanel {
    init() {
        super.init(contentRect: NSRect(x: 0, y: 0, width: 560, height: 260), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        level = .screenSaver
        ignoresMouseEvents = true
        hidesOnDeactivate = false
        isReleasedWhenClosed = false
        sharingType = .none
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
    }
    override var canBecomeKey: Bool { return false }
    override var canBecomeMain: Bool { return false }
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { return frameRect }
}
final class Question: NSPanel {
    override var canBecomeKey: Bool { return true }
}

/// The notch and the question answer the first click, even while another app is in front.
final class Touch: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { return true }
}

/// Hands messages from one web page to one function.
final class Ears: NSObject, WKScriptMessageHandler {
    let hear: (WKScriptMessage) -> Void
    init(_ hear: @escaping (WKScriptMessage) -> Void) { self.hear = hear }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { hear(m) }
}

/// Sees and controls the front window, the way a screen reader does.
final class Hands {
    static let mark: Int64 = 0xC41EF
    private var seen: [Int: AXUIElement] = [:]
    private var names: [Int: String] = [:]
    private let lock = NSLock()
    private var last = CGPoint.zero
    private var quietUntil = Date.distantPast
    private var watching = false
    private var timer: Timer?
    private var keys: Any?
    private var firstEscape = Date.distantPast
    let stop: (String) -> Void
    init(stop: @escaping (String) -> Void) { self.stop = stop }

    var isWatching: Bool { lock.lock(); defer { lock.unlock() }; return watching }

    /// Stops everything when the person presses Escape twice or takes the mouse. Called on the main thread.
    func watch(_ on: Bool) {
        lock.lock()
        watching = on
        last = Hands.mouse()
        quietUntil = Date().addingTimeInterval(0.25)
        lock.unlock()
        timer?.invalidate()
        timer = nil
        if let k = keys { NSEvent.removeMonitor(k) }
        keys = nil
        if !on { return }
        let t = Timer(timeInterval: 0.04, repeats: true) { [weak self] _ in self?.look() }
        RunLoop.main.add(t, forMode: .common)
        timer = t
        keys = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] e in
            guard let me = self, e.keyCode == 53, e.cgEvent?.getIntegerValueField(.eventSourceUserData) != Hands.mark else { return }
            if Date().timeIntervalSince(me.firstEscape) < 0.7 { me.firstEscape = .distantPast; me.stop("Escape pressed twice") } else { me.firstEscape = Date() }
        }
    }
    private func look() {
        let p = Hands.mouse()
        lock.lock()
        let moved = watching && Date() > quietUntil && abs(p.x - last.x) + abs(p.y - last.y) > 48
        if moved { watching = false }
        lock.unlock()
        if moved { stop("You moved the mouse") }
    }
    /// The pointer, counted from the top left of the first screen.
    static func mouse() -> CGPoint { return CGEvent(source: nil)?.location ?? .zero }

    private func attr(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
        var v: CFTypeRef?
        return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
    }
    private func string(_ e: AXUIElement, _ name: String) -> String { return (attr(e, name) as? String) ?? "" }
    private func element(_ e: AXUIElement, _ name: String) -> AXUIElement? {
        guard let v = attr(e, name), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
        return (v as! AXUIElement)
    }
    private func clip(_ s: String, _ n: Int) -> String {
        let t = s.replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces)
        return t.count > n ? String(t.prefix(n)) + "..." : t
    }
    private func box(_ e: AXUIElement) -> CGRect? {
        guard let a = attr(e, "AXPosition"), let b = attr(e, "AXSize"), CFGetTypeID(a) == AXValueGetTypeID(), CFGetTypeID(b) == AXValueGetTypeID() else { return nil }
        var p = CGPoint.zero
        var s = CGSize.zero
        guard AXValueGetValue(a as! AXValue, .cgPoint, &p), AXValueGetValue(b as! AXValue, .cgSize, &s) else { return nil }
        return CGRect(origin: p, size: s)
    }
    private func label(_ e: AXUIElement) -> String {
        for k in ["AXTitle", "AXDescription", "AXPlaceholderValue", "AXHelp"] { let s = clip(string(e, k), 120); if s != "" { return s } }
        if string(e, "AXRole") == "AXStaticText" { return clip(string(e, "AXValue"), 120) }
        if let t = element(e, "AXTitleUIElement") { return clip(string(t, "AXValue"), 120) }
        return ""
    }
    /// The name of a thing, or of what it sits in.
    private func named(_ e: AXUIElement) -> String {
        var at: AXUIElement? = e
        for _ in 0..<3 { guard let x = at else { break }; let n = label(x); if n != "" { return n }; at = element(x, "AXParent") }
        return ""
    }
    private func secret(_ e: AXUIElement) -> Bool { return string(e, "AXSubrole") == "AXSecureTextField" }

    private func front() throws -> (app: AXUIElement, process: String, title: String, id: String) {
        guard let a = NSWorkspace.shared.frontmostApplication else { throw Fail("No window is in front.") }
        if a.processIdentifier == getpid() { throw Fail("KIKI OS itself is in front. Open the app you want first.") }
        let e = AXUIElementCreateApplication(a.processIdentifier)
        AXUIElementSetMessagingTimeout(e, 2)
        let w = element(e, "AXFocusedWindow")
        return (e, a.localizedName ?? "unknown", w.map { string($0, "AXTitle") } ?? "", String(a.processIdentifier))
    }
    private func trusted() throws {
        let ask = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
        if !AXIsProcessTrustedWithOptions(ask) { throw Fail("Allow KIKI OS under System Settings, Privacy and Security, Accessibility, then try again.") }
    }
    private func number(_ a: Fields, _ k: String) -> Int { return (a[k] as? NSNumber)?.intValue ?? 0 }
    private func find(_ id: Int, _ p: CGPoint) throws -> AXUIElement? {
        if id > 0 {
            guard let e = seen[id] else { throw Fail("That id is out of date. Look again.") }
            if label(e) != names[id] { throw Fail("The screen changed. Look again.") }
            return e
        }
        var e: AXUIElement?
        return AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &e) == .success ? e : nil
    }

    func describe(_ a: Fields) throws -> Fields {
        try trusted()
        let f = try front()
        var out: Fields = ["process": f.process, "title": f.title, "hwnd": f.id, "name": "", "type": "", "password": IsSecureEventInputEnabled(), "x": 0, "y": 0, "value": ""]
        if (a["op"] as? String) == "click" {
            let d = CGDisplayBounds(CGMainDisplayID())
            var p = CGPoint(x: CGFloat(number(a, "x")) * d.width / 1000, y: CGFloat(number(a, "y")) * d.height / 1000)
            let id = number(a, "id")
            if let e = try find(id, p) {
                out["name"] = id > 0 ? label(e) : named(e)
                out["type"] = string(e, "AXRole")
                out["password"] = secret(e)
                if id > 0, let r = box(e) { p = CGPoint(x: r.midX, y: r.midY) }
            }
            out["x"] = Int(p.x)
            out["y"] = Int(p.y)
        } else if let e = element(f.app, "AXFocusedUIElement") {
            let hidden = secret(e) || IsSecureEventInputEnabled()
            out["name"] = named(e)
            out["type"] = string(e, "AXRole")
            out["password"] = hidden
            if !hidden { out["value"] = clip(string(e, "AXValue"), 2000) }
        }
        return out
    }
    private func list() throws -> String {
        let f = try front()
        guard let w = element(f.app, "AXFocusedWindow") else { return "App: \(f.process)\nThis window does not describe its contents. Use screenshot." }
        seen = [:]
        names = [:]
        var out = "App: \(f.process)\nWindow: \(clip(f.title, 200))\n"
        var queue: [AXUIElement] = [w]
        var at = 0
        var id = 0
        let kinds: Set<String> = ["AXButton", "AXLink", "AXTextField", "AXTextArea", "AXCheckBox", "AXRadioButton", "AXPopUpButton", "AXMenuButton", "AXComboBox", "AXTab", "AXStaticText", "AXHeading", "AXCell", "AXSlider", "AXImage", "AXMenuItem"]
        let end = Date().addingTimeInterval(6)
        while at < queue.count && at < 4000 && Date() < end {
            let e = queue[at]
            at += 1
            let role = string(e, "AXRole")
            if kinds.contains(role), let r = box(e), r.width > 2, r.height > 2 {
                let field = role.hasPrefix("AXText") || role == "AXComboBox"
                let n = label(e)
                if n != "" || field || role == "AXButton" {
                    if id >= 260 || out.count > 14000 { out += "(more items not shown, scroll or narrow down)\n"; break }
                    id += 1
                    seen[id] = e
                    names[id] = n
                    out += "[\(id)] \(role.dropFirst(2)) \"\(n)\""
                    if secret(e) { out += " password field, contents hidden" } else if field { let v = clip(string(e, "AXValue"), 160); if v != "" { out += " contains \"\(v)\"" } }
                    if (attr(e, "AXFocused") as? Bool) == true { out += " focused" }
                    out += "\n"
                }
            }
            if let kids = attr(e, "AXChildren") as? [AXUIElement] { queue.append(contentsOf: kids.prefix(400)) }
        }
        return id == 0 ? out + "This window does not describe its contents. Use screenshot." : out
    }
    /// The words in the front window, once. Nothing can be pressed with this.
    func peek() throws -> String {
        try trusted()
        let f = try front()
        guard let w = element(f.app, "AXFocusedWindow") else { return "App: \(f.process)\nThis window does not describe its contents." }
        var out = "App: \(f.process)\nWindow: \(clip(f.title, 200))\n\n"
        var stack: [AXUIElement] = [w]
        var seenCount = 0
        var last = ""
        let end = Date().addingTimeInterval(4)
        while let e = stack.popLast(), seenCount < 6000, out.count < 20000, Date() < end {
            seenCount += 1
            if secret(e) { continue }
            let role = string(e, "AXRole")
            if ["AXStaticText", "AXTextField", "AXTextArea", "AXHeading", "AXLink"].contains(role) {
                let v = clip(string(e, "AXValue"), 6000)
                let t = v == "" ? label(e) : v
                if t != "" && !last.contains(t) { out += t + "\n"; last = t }
            }
            if let kids = attr(e, "AXChildren") as? [AXUIElement] { stack.append(contentsOf: kids.prefix(400).reversed()) }
        }
        return out
    }
    private func must(_ id: String, _ title: String? = nil) throws {
        let f = try front()
        if f.id != id || (title != nil && f.title != title) { throw Fail("A different window came to the front, so nothing was done. Look again.") }
    }
    private func post(_ e: CGEvent?) {
        e?.setIntegerValueField(.eventSourceUserData, value: Hands.mark)
        e?.post(tap: .cghidEventTap)
    }
    private func press(_ code: CGKeyCode, _ flags: CGEventFlags = []) {
        for down in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down); e?.flags = flags; post(e); usleep(8000) }
    }
    private func click(_ p: CGPoint, _ times: Int) {
        let from = Hands.mouse()
        for i in 1...8 {
            let t = 1 - pow(1 - CGFloat(i) / 8, 3)
            let q = CGPoint(x: from.x + (p.x - from.x) * t, y: from.y + (p.y - from.y) * t)
            lock.lock()
            last = q
            quietUntil = Date().addingTimeInterval(0.12)
            lock.unlock()
            post(CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: q, mouseButton: .left))
            usleep(10000)
        }
        for n in 1...times {
            for kind in [CGEventType.leftMouseDown, CGEventType.leftMouseUp] {
                let e = CGEvent(mouseEventSource: nil, mouseType: kind, mouseCursorPosition: p, mouseButton: .left)
                e?.setIntegerValueField(.mouseEventClickState, value: Int64(n))
                post(e)
            }
            usleep(40000)
        }
    }
    private func write(_ s: String, _ id: String) throws {
        let units = Array(s.replacingOccurrences(of: "\r", with: "").utf16)
        var i = 0
        while i < units.count {
            if !isWatching { throw Fail("Stopped while typing.") }
            try must(id)
            if IsSecureEventInputEnabled() { throw Fail("That is a password field, so nothing was typed.") }
            if units[i] == 10 { press(36); i += 1; continue }
            var n = 0
            while i + n < units.count && n < 16 && units[i + n] != 10 { n += 1 }
            if n > 1 && UTF16.isLeadSurrogate(units[i + n - 1]) { n -= 1 }
            let bit = Array(units[i..<(i + n)])
            for down in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down); e?.flags = []; e?.keyboardSetUnicodeString(stringLength: bit.count, unicodeString: bit); post(e) }
            i += n
            usleep(12000)
        }
    }
    static let codes: [String: Int] = ["enter": 36, "tab": 48, "esc": 53, "space": 49, "backspace": 51, "delete": 117, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "up": 126, "down": 125, "left": 123, "right": 124, "f1": 122, "f2": 120, "f3": 99, "f4": 118, "f5": 96, "f6": 97, "f7": 98, "f8": 100, "f9": 101, "f10": 109, "f11": 103, "f12": 111, "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "=": 24, "9": 25, "7": 26, "-": 27, "8": 28, "0": 29, "]": 30, "o": 31, "u": 32, "[": 33, "i": 34, "p": 35, "l": 37, "j": 38, "'": 39, "k": 40, ";": 41, "\\": 42, ",": 43, "/": 44, "n": 45, "m": 46, ".": 47, "`": 50]

    func act(_ a: Fields) throws -> String {
        let at = (a["at"] as? Fields) ?? [:]
        let id = (at["hwnd"] as? String) ?? ""
        let to = (a["to"] as? String) ?? ""
        switch (a["op"] as? String) ?? "" {
        case "openApp": return try openApp((a["name"] as? String) ?? "")
        case "volume": return try volume(to)
        case "media":
            media(to == "play" ? 16 : to == "next" ? 17 : 18)
            return "Pressed."
        case "look":
            try trusted()
            return try list()
        case "scroll":
            try trusted()
            post(CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: (a["direction"] as? String) == "up" ? 12 : -12, wheel2: 0, wheel3: 0))
            return "Scrolled."
        case "click":
            try trusted()
            try must(id, at["title"] as? String)
            let p = CGPoint(x: number(at, "x"), y: number(at, "y"))
            let item = number(a, "id")
            let e = try find(item, p)
            let now = e.map { item > 0 ? label($0) : named($0) } ?? ""
            if now != ((at["name"] as? String) ?? "") { throw Fail("The screen changed, so nothing was pressed. Look again.") }
            click(p, (a["double"] as? Bool) == true ? 2 : 1)
            return "Clicked."
        case "type":
            try trusted()
            try must(id, at["title"] as? String)
            try write((a["text"] as? String) ?? "", id)
            return "Typed."
        case "keys":
            try trusted()
            try must(id, at["title"] as? String)
            var flags: CGEventFlags = []
            var main: Int?
            for k in (a["keyList"] as? [String]) ?? [] {
                switch k {
                case "ctrl": flags.insert(.maskControl)
                case "alt": flags.insert(.maskAlternate)
                case "shift": flags.insert(.maskShift)
                case "cmd", "win": flags.insert(.maskCommand)
                default: main = Hands.codes[k]
                }
            }
            guard let code = main else { throw Fail("Add a key to press.") }
            press(CGKeyCode(code), flags)
            return "Pressed."
        default: throw Fail("Unknown action.")
        }
    }
    @discardableResult static func run(_ tool: String, _ args: [String]) throws -> String {
        let p = Process()
        let out = Pipe()
        p.executableURL = URL(fileURLWithPath: tool)
        p.arguments = args
        p.standardOutput = out
        p.standardError = FileHandle.nullDevice
        try p.run()
        let d = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        if p.terminationStatus != 0 { throw Fail("macOS could not do that.") }
        return (String(data: d, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    private func openApp(_ name: String) throws -> String {
        do { try Hands.run("/usr/bin/open", ["-a", name]) } catch { throw Fail("No installed app is called \(name).") }
        return "Opened \(name)."
    }
    private func volume(_ to: String) throws -> String {
        let line = ["up": "set volume output volume ((output volume of (get volume settings)) + 10)", "down": "set volume output volume ((output volume of (get volume settings)) - 10)", "mute": "set volume with output muted", "unmute": "set volume without output muted"]
        guard let s = line[to] else { throw Fail("Unknown action.") }
        try Hands.run("/usr/bin/osascript", ["-e", s])
        return "Done."
    }
    private func media(_ key: Int) {
        for state in [0xA, 0xB] {
            let e = NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: UInt(state << 8)), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: (key << 16) | (state << 8), data2: -1)
            e?.cgEvent?.post(tap: .cghidEventTap)
        }
    }
    func capture() throws -> String {
        if !CGPreflightScreenCaptureAccess() { CGRequestScreenCaptureAccess(); throw Fail("Allow KIKI OS under System Settings, Privacy and Security, Screen Recording, then open the app again.") }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("kiki-\(UUID().uuidString).jpg")
        defer { try? FileManager.default.removeItem(at: file) }
        try Hands.run("/usr/sbin/screencapture", ["-x", "-m", "-t", "jpg", file.path])
        try Hands.run("/usr/bin/sips", ["--resampleWidth", "1280", file.path])
        return try Data(contentsOf: file).base64EncodedString()
    }
}

final class Shell: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, NSSpeechRecognizerDelegate {
    static weak var me: Shell?
    private let engine: JSContext = JSContext()
    private let parts = Parts()
    fileprivate var window: NSWindow!
    private var main: WKWebView!
    private let barWindow = Clear()
    private let cursorWindow = Clear()
    private var bar: WKWebView!
    private var cursor: WKWebView!
    private var hands: Hands!
    private var status: NSStatusItem?
    private var eyes: Timer?
    private var lastMouse = NSPoint.zero
    private var cursorScreen: NSRect?
    private var keep = true
    private var locked = false
    private var hotKey: EventHotKeyRef?
    private var ear: NSSpeechRecognizer?
    private var orders: NSSpeechRecognizer?
    private var awake: NSObjectProtocol?
    private var door: NWListener?
    private var answer: ((Bool) -> Void)?
    private var question: Question?
    private var asking: WKWebView?

    func applicationDidFinishLaunching(_ n: Notification) {
        Shell.me = self
        hands = Hands { [weak self] why in DispatchQueue.main.async { self?.event("stop", why) } }
        menus()
        startEngine()
        bar = localView("bar.html") { [weak self] m, v in self?.barSaid(m, v) }
        cursor = localView("cursor.html") { [weak self] m, v in if m == "there" { self?.event("there", v) } else if m == "cursor-ready" { self?.event("cursor-ready", nil) } }
        barWindow.contentView = bar
        cursorWindow.contentView = cursor
        startMain()
        let c = DistributedNotificationCenter.default()
        c.addObserver(self, selector: #selector(lockedNow), name: NSNotification.Name("com.apple.screenIsLocked"), object: nil)
        c.addObserver(self, selector: #selector(unlockedNow), name: NSNotification.Name("com.apple.screenIsUnlocked"), object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(soundGone), name: NSNotification.Name.AVCaptureDeviceWasDisconnected, object: nil)
        var kind = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in DispatchQueue.main.async { Shell.me?.event("wake", nil) }; return noErr }, 1, &kind, nil, nil)
        _ = setKey("CommandOrControl+Shift+Space")
    }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows: Bool) -> Bool { event("show", nil); return false }
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { return false }
    @objc private func lockedNow() { locked = true }
    @objc private func unlockedNow() { locked = false }
    /// Says so when the wake word can no longer work, instead of going quiet.
    @objc private func soundGone() {
        DispatchQueue.main.async { if self.ear != nil && AVCaptureDevice.default(for: .audio) == nil { self.ear?.stopListening(); self.ear = nil; self.event("wake-off", "The microphone went away.") } }
    }

    // MARK: windows

    private func menus() {
        let all = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) { let top = NSMenuItem(); let m = NSMenu(title: title); items.forEach { m.addItem($0) }; top.submenu = m; all.addItem(top) }
        func item(_ t: String, _ s: Selector, _ k: String) -> NSMenuItem { return NSMenuItem(title: t, action: s, keyEquivalent: k) }
        add(appName, [item("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), item("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q")])
        add("Edit", [item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "Z"), item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a")])
        add("Window", [item("Minimise", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Close", #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = all
        let s = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        s.button?.image = NSImage(systemSymbolName: "circle.hexagongrid.fill", accessibilityDescription: appName)
        let m = NSMenu()
        for (t, a) in [("Open", #selector(showMe)), ("Talk", #selector(talk))] { let i = NSMenuItem(title: t, action: a, keyEquivalent: ""); i.target = self; m.addItem(i) }
        m.addItem(NSMenuItem.separator())
        m.addItem(NSMenuItem(title: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: ""))
        s.menu = m
        status = s
    }
    @objc private func showMe() { event("show", nil) }
    @objc private func talk() { event("wake", nil) }

    private func localView(_ page: String, _ said: @escaping (String, Any?) -> Void) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(parts, forURLScheme: "kiki")
        c.websiteDataStore = .nonPersistent()
        c.userContentController.add(Ears { m in
            guard let s = m.body as? String, let d = parse(s) as? Fields, let name = d["m"] as? String else { return }
            said(name, d["v"] is NSNull ? nil : d["v"])
        }, name: "kiki")
        let w = Touch(frame: NSRect(x: 0, y: 0, width: 560, height: 260), configuration: c)
        w.setValue(false, forKey: "drawsBackground")
        w.autoresizingMask = [.width, .height]
        w.load(URLRequest(url: URL(string: "kiki://localhost/\(page)")!))
        return w
    }
    private func startMain() {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(parts, forURLScheme: "kiki")
        c.mediaTypesRequiringUserActionForPlayback = []
        let bridge = text("page.js").replacingOccurrences(of: "__SITE__", with: site).replacingOccurrences(of: "__OS__", with: "mac")
        c.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        c.userContentController.add(Ears { [weak self] m in
            guard let me = self, m.frameInfo.isMainFrame, let s = m.body as? String else { return } // sealed tools live in frames and are never heard
            let url = m.frameInfo.request.url
            if isMine(url) { me.engine.objectForKeyedSubscript("__page")?.call(withArguments: [s]) } else if url?.scheme == "kiki" { me.loadSite() }
        }, name: "kiki")
        main = WKWebView(frame: .zero, configuration: c)
        main.navigationDelegate = self
        main.uiDelegate = self
        main.underPageBackgroundColor = .black
        let area = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 840)
        let size = NSSize(width: min(1280, area.width - 40), height: min(840, area.height - 40))
        window = NSWindow(contentRect: NSRect(origin: NSPoint(x: area.midX - size.width / 2, y: area.midY - size.height / 2), size: size), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = appName
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = .black
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 400, height: 600)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = main
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        loadSite()
    }
    private func loadSite() { if let u = URL(string: site + "/app/") { main.load(URLRequest(url: u)) } }
    func windowShouldClose(_ w: NSWindow) -> Bool {
        if keep { window.orderOut(nil); event("away", nil) } else { NSApp.terminate(nil) }
        return false
    }
    func windowDidMiniaturize(_ n: Notification) { event("away", nil) }

    // MARK: the web page

    // The long names pin each method to Apple's own, so none can be skipped by a small change in a newer version.
    @objc(webView:decidePolicyForNavigationAction:decisionHandler:) func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        if a.shouldPerformDownload { decisionHandler(.download); return }
        let url = a.request.url
        if let f = a.targetFrame, !f.isMainFrame { decisionHandler(.allow); return } // the page's own rules decide what may be framed
        if isMine(url) || url?.absoluteString == "kiki://localhost/offline.html" { decisionHandler(.allow); return }
        decisionHandler(.cancel)
        openURL(url)
    }
    @objc(webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:) func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { openURL(a.request.url); return nil }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
        let code = (e as NSError).code
        if code != NSURLErrorCancelled && code != 102 { w.load(URLRequest(url: URL(string: "kiki://localhost/offline.html")!)) }
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { event("crash", nil); loadSite() }
    @objc(webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:) func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        decisionHandler(f.isMainFrame && isMine(f.request.url) && type == .microphone ? .grant : .deny)
    }
    @objc(webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:) func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        let o = NSOpenPanel()
        o.allowsMultipleSelection = p.allowsMultipleSelection
        o.beginSheetModal(for: window) { r in completionHandler(r == .OK ? o.urls : nil) }
    }
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    @objc(download:decideDestinationUsingResponse:suggestedFilename:completionHandler:) func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler: @escaping @MainActor (URL?) -> Void) {
        let o = NSSavePanel()
        o.nameFieldStringValue = name
        o.beginSheetModal(for: window) { a in if let u = o.url, a == .OK { try? FileManager.default.removeItem(at: u); completionHandler(u) } else { completionHandler(nil) } }
    }

    // MARK: core.js

    private func startEngine() {
        engine.exceptionHandler = { _, e in NSLog("core: %@", e?.toString() ?? "") }
        let host: @convention(block) (Int, String, String) -> Void = { [weak self] i, op, args in DispatchQueue.main.async { self?.host(i, op, (parse(args) as? Fields) ?? [:]) } }
        let later: @convention(block) (Int, Double) -> Void = { [weak self] i, ms in DispatchQueue.main.asyncAfter(deadline: .now() + ms / 1000) { self?.engine.objectForKeyedSubscript("__fire")?.call(withArguments: [i]) } }
        let reply: @convention(block) (String) -> Void = { [weak self] s in DispatchQueue.main.async { self?.main.evaluateJavaScript("window.__kiki&&window.__kiki(\(s))", completionHandler: nil) } }
        engine.setObject(host, forKeyedSubscript: "__host" as NSString)
        engine.setObject(later, forKeyedSubscript: "__later" as NSString)
        engine.setObject(reply, forKeyedSubscript: "__reply" as NSString)
        for f in ["risk.js", "core.js", "glue.js"] { engine.evaluateScript(text(f)) }
    }
    func event(_ name: String, _ data: Any?) { engine.objectForKeyedSubscript("__event")?.call(withArguments: [name, json(data)]) }
    private func tell(_ w: WKWebView?, _ m: Any) { w?.evaluateJavaScript("window.__kiki&&window.__kiki(\(json(m)))", completionHandler: nil) }
    private func done(_ i: Int, _ value: Any?) { engine.objectForKeyedSubscript("__done")?.call(withArguments: [i, true, json(value)]) }
    private func failed(_ i: Int, _ e: Error) { engine.objectForKeyedSubscript("__done")?.call(withArguments: [i, false, e.localizedDescription]) }
    private func away(_ i: Int, _ job: @escaping () throws -> Any?) {
        DispatchQueue.global(qos: .userInitiated).async {
            do { let v = try job(); DispatchQueue.main.async { self.done(i, v) } } catch { DispatchQueue.main.async { self.failed(i, error) } }
        }
    }
    private func barSaid(_ m: String, _ v: Any?) {
        if m == "stop" { event("stop", "You pressed Stop.") }
        if m == "open" { event("open", nil) }
        if m == "over" { barWindow.ignoresMouseEvents = (v as? Bool) != true }
    }

    private func host(_ i: Int, _ op: String, _ a: Fields) {
        let on = (a["on"] as? Bool) == true
        let show = (a["show"] as? Bool) == true
        let h = hands!
        do {
            switch op {
            case "emit": tell(main, ["event": a["event"] ?? NSNull(), "data": a["data"] ?? NSNull()] as Fields); done(i, nil)
            case "state": done(i, ["here": window.isVisible && !window.isMiniaturized && NSApp.isActive, "locked": locked, "site": isMine(main.url)] as Fields)
            case "main":
                if show { if window.isMiniaturized { window.deminiaturize(nil) }; NSApp.activate(ignoringOtherApps: true); window.makeKeyAndOrderFront(nil) } else { let front = NSApp.isActive; window.orderOut(nil); if front { NSApp.hide(nil); NSApp.unhideWithoutActivation() } }
                done(i, nil)
            case "bar": showBar(show); done(i, nil)
            case "bar-text": tell(bar, a); done(i, nil)
            case "cursor": done(i, showCursor(show, a))
            case "cursor-text": tell(cursor, a); done(i, nil)
            case "ask": ask(a) { yes in self.done(i, yes) }
            case "watch": hands.watch(on); done(i, nil)
            case "describe": away(i) { try h.describe(a) }
            case "act": away(i) { try h.act(a) }
            case "peek": away(i) { try h.peek() }
            case "capture": away(i) { try h.capture() }
            case "open": openURL(URL(string: (a["url"] as? String) ?? "")); done(i, nil)
            case "key": done(i, setKey(a["key"] as? String))
            case "keep": keep = on; done(i, nil)
            case "awake":
                if let x = awake { ProcessInfo.processInfo.endActivity(x); awake = nil }
                if on { awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled], reason: "Listening for its name") }
                done(i, nil)
            case "startup":
                if on { try SMAppService.mainApp.register() } else if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() }
                done(i, nil)
            case "wake": try wake(a["word"] as? String); done(i, nil)
            case "play": try play(a["phrases"] as? [String]); done(i, nil)
            case "signin": try signIn((a["challenge"] as? String) ?? "", (a["gmail"] as? Bool) == true); done(i, nil)
            default: throw Fail("Unknown action.")
            }
        } catch { failed(i, error) }
    }

    // MARK: notch and cursor

    private func screenUnderMouse() -> NSScreen? { let p = NSEvent.mouseLocation; return NSScreen.screens.first { NSMouseInRect(p, $0.frame, false) } ?? NSScreen.main }
    private func showBar(_ on: Bool) {
        eyes?.invalidate()
        eyes = nil
        barWindow.ignoresMouseEvents = true
        guard on, let s = screenUnderMouse() else { barWindow.orderOut(nil); return }
        barWindow.setFrame(NSRect(x: s.frame.midX - 280, y: s.frame.maxY - 260, width: 560, height: 260), display: true)
        barWindow.orderFrontRegardless()
        let t = Timer(timeInterval: 0.06, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.follow() }
        }
        RunLoop.main.add(t, forMode: .common)
        eyes = t
    }
    private func follow() {
        let p = NSEvent.mouseLocation
        if p == lastMouse { return }
        lastMouse = p
        let r = barWindow.frame
        tell(bar, ["at": r.contains(p) ? [Double(p.x - r.minX), Double(r.maxY - p.y)] : [-1.0, -1.0]])
    }
    /// Points arrive counted from the top left of the first screen; windows count from its bottom left.
    private func showCursor(_ on: Bool, _ a: Fields) -> Any? {
        guard on else { cursorWindow.orderOut(nil); cursorScreen = nil; return nil }
        let height = NSScreen.screens.first?.frame.height ?? 0
        let p = NSPoint(x: (a["x"] as? NSNumber)?.doubleValue ?? 0, y: Double(height) - ((a["y"] as? NSNumber)?.doubleValue ?? 0))
        let f = (NSScreen.screens.first { NSMouseInRect(p, $0.frame, false) } ?? NSScreen.main)?.frame ?? .zero
        var from: Any = NSNull()
        if f != cursorScreen { cursorScreen = f; cursorWindow.setFrame(f, display: true); from = [Double(f.width / 2), 0.0] }
        cursorWindow.orderFrontRegardless()
        return ["from": from, "to": [Double(p.x - f.minX), Double(f.maxY - p.y)]] as Fields
    }

    // MARK: questions, key, wake word, sign-in

    /// A question only this app can ask and only the person can answer.
    private func ask(_ q: Fields, _ end: @escaping (Bool) -> Void) {
        answer?(false)
        let before = NSWorkspace.shared.frontmostApplication
        let area = screenUnderMouse()?.visibleFrame ?? .zero
        let w = Question(contentRect: NSRect(x: area.midX - 240, y: area.midY - 150, width: 480, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
        w.isReleasedWhenClosed = false
        w.level = .modalPanel
        w.hidesOnDeactivate = false
        w.backgroundColor = NSColor(white: 0.04, alpha: 1)
        w.sharingType = .none
        answer = { [weak self] yes in
            self?.answer = nil
            w.orderOut(nil)
            w.contentView = nil
            self?.asking = nil
            self?.question = nil
            if before?.processIdentifier != ProcessInfo.processInfo.processIdentifier { before?.activate(options: []) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { end(yes) }
        }
        let v = localView("ask.html") { [weak self] m, v in
            if m == "ready" { self?.tell(self?.asking, q) }
            if m == "size" { let t = max(180, min(640, CGFloat((v as? NSNumber)?.doubleValue ?? 300))); w.setFrame(NSRect(x: area.midX - 240, y: area.midY - t / 2, width: 480, height: t), display: true); NSApp.activate(ignoringOtherApps: true); w.makeKeyAndOrderFront(nil); if let a = self?.asking { w.makeFirstResponder(a) } }
            if m == "answer" { self?.answer?((v as? Bool) == true) }
        }
        asking = v
        question = w
        w.contentView = v
        NSApp.activate(ignoringOtherApps: true)
        w.makeKeyAndOrderFront(nil)
        w.orderFrontRegardless()
    }
    /// Takes the new key first, so a refused one leaves the old one working.
    private func setKey(_ key: String?) -> Bool {
        guard let k = key else { if let h = hotKey { UnregisterEventHotKey(h) }; hotKey = nil; return true }
        var mods = 0
        var code: Int?
        for x in k.components(separatedBy: "+") {
            switch x {
            case "CommandOrControl", "Super": mods |= cmdKey
            case "Control": mods |= controlKey
            case "Alt": mods |= optionKey
            case "Shift": mods |= shiftKey
            default: code = Hands.codes[x.lowercased()]
            }
        }
        guard let c = code else { return false }
        let old = hotKey
        if let h = old { UnregisterEventHotKey(h) }
        var fresh: EventHotKeyRef?
        let r = RegisterEventHotKey(UInt32(c), UInt32(mods), EventHotKeyID(signature: OSType(0x43484946), id: 1), GetApplicationEventTarget(), 0, &fresh)
        hotKey = r == noErr ? fresh : nil
        if r == noErr { UserDefaults.standard.set(k, forKey: "key") } else if let o = UserDefaults.standard.string(forKey: "key"), o != k { _ = setKey(o) }
        return r == noErr
    }
    /// Listens for "Hey <name>" with the recogniser built into macOS. Nothing is recorded or sent anywhere.
    private func wake(_ word: String?) throws {
        ear?.stopListening()
        ear = nil
        guard let w = word else { return }
        guard let e = NSSpeechRecognizer() else { throw Fail("This Mac has no speech recogniser.") }
        e.delegate = self
        e.commands = ["hey \(w)", "okay \(w)", "hello \(w)"]
        e.listensInForegroundOnly = false
        e.blocksOtherRecognizers = false
        e.startListening()
        ear = e
    }
    /// Play mode: the same recogniser, with the short orders instead of the name.
    private func play(_ phrases: [String]?) throws {
        orders?.stopListening()
        orders = nil
        guard let list = phrases, !list.isEmpty else { return }
        guard let e = NSSpeechRecognizer() else { throw Fail("This Mac has no speech recogniser.") }
        e.delegate = self
        e.commands = list
        e.listensInForegroundOnly = false
        e.blocksOtherRecognizers = false
        e.startListening()
        orders = e
    }
    func speechRecognizer(_ s: NSSpeechRecognizer, didRecognizeCommand c: String) { if s === orders { event("heard", c) } else { event("wake", nil) } }

    /// Opens the person's own browser and waits on this computer for a one-time code.
    private func signIn(_ challenge: String, _ gmail: Bool) throws {
        door?.cancel()
        let p = NWParameters.tcp
        p.requiredLocalEndpoint = NWEndpoint.hostPort(host: "127.0.0.1", port: .any)
        let d = try NWListener(using: p)
        door = d
        d.newConnectionHandler = { [weak self] c in
            c.start(queue: .main)
            c.receive(minimumIncompleteLength: 1, maximumLength: 16384) { data, _, _, _ in
                let line = String(data: data ?? Data(), encoding: .utf8)?.components(separatedBy: "\r\n").first ?? ""
                var grant: String?
                var why: String?
                if let r = line.range(of: "^GET /done\\?grant=[A-Za-z0-9_-]{20,8192} ", options: .regularExpression) { grant = String(line[r].dropFirst("GET /done?grant=".count).dropLast()) }
                else if let r = line.range(of: "^GET /done\\?error=[a-z-]{3,20} ", options: .regularExpression) { why = String(line[r].dropFirst("GET /done?error=".count).dropLast()) }
                let found = grant != nil || why != nil
                let body = grant != nil ? "You are signed in. KIKI OS is open, so you can close this tab." : why != nil ? "Sign-in did not finish. KIKI OS tells you why, so you can close this tab." : "Not found"
                let head = "HTTP/1.1 \(found ? "200 OK" : "404 Not Found")\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: \(body.utf8.count)\r\nConnection: close\r\n\r\n"
                c.send(content: Data((head + body).utf8), completion: .contentProcessed { _ in c.cancel() })
                if let g = grant ?? why { let name = grant != nil ? "grant" : "grant-failed"; d.cancel(); DispatchQueue.main.async { self?.event(name, g) } }
            }
        }
        d.stateUpdateHandler = { s in
            if case .ready = s, let port = d.port { openURL(URL(string: "\(site)/api/auth/login?challenge=\(challenge)&app=2&port=\(port.rawValue)\(gmail ? "&gmail=1" : "")")) }
        }
        d.start(queue: .main)
        DispatchQueue.main.asyncAfter(deadline: .now() + 600) { d.cancel() }
    }
}

@main @MainActor enum Start {
    static let shell = Shell()
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        app.delegate = shell
        app.run()
    }
}
