package dev.kikios.app;

import java.util.regex.Pattern;

/**
 * Decides whether a touch may run, must be approved, or is refused. The AI cannot change or skip this.
 * The first four patterns are the same as in desktop/risk.js. A test fails if they ever differ.
 */
final class Risk {
    static final Pattern DANGER = Pattern.compile("\\b(send|submit|post|publish|share|tweet|reply|forward|pay|buy|purchase|order|checkout|check out|transfer|withdraw|donate|subscribe|book|confirm|approve|accept|agree|allow|grant|authori[sz]e|delete|remove|erase|discard|trash|empty|reset|format|uninstall|install|run|sign out|log ?out|sign in|log ?in|unsubscribe|block|report|leave|call|join|deactivate|cancel (?:plan|subscription|order)|overwrite|replace|yes|don'?t save|end task|shut ?down|restart|भेजें|enviar|envoyer|senden)\\b", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    static final Pattern MESSAGING = Pattern.compile("whatsapp|telegram|slack|teams|discord|messenger|signal|instagram|linkedin|skype|zoom|outlook|thunderbird|gmail|mail|messages|inbox|twitter|\\bx\\.com|facebook|chatgpt|claude", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    static final Pattern VAULT = Pattern.compile("1password|bitwarden|lastpass|dashlane|keepass|nordpass|proton ?pass|credential manager|keychain|authenticator|windows security|user account control|password manager", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    static final Pattern MONEY = Pattern.compile("\\b(net ?banking|internet banking|online banking|bank|hdfc|icici|sbi|yono|kotak|imobile|paypal|razorpay|paytm|phonepe|google pay|gpay|stripe|coinbase|binance|wazirx|zerodha|groww|upstox|brokerage|wallet)\\b", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    /** Text long enough to carry someone's information to a website. */
    static final Pattern CARRIES = Pattern.compile("(?:https?:\\/\\/|\\.[a-z]{2,}(?::\\d+)?[/?])[^\\r\\n]{60,}|[^\\s/]{60,}\\.[a-z]{2,}", Pattern.CASE_INSENSITIVE);
    /** Phone apps for money that the list above does not name. */
    static final Pattern PHONE_MONEY = Pattern.compile("yono|\\bupi\\b|\\bbhim\\b|\\bpay\\b|\\bcred\\b|\\bbanking\\b|mobikwik|airtel ?money|jupiter money", Pattern.CASE_INSENSITIVE);
    /** Screens that change how the phone works: every press there is approved one at a time. */
    static final Pattern SYSTEM = Pattern.compile("com\\.android\\.settings|\\.settings\\b|packageinstaller|permissioncontroller|com\\.android\\.vending|device ?admin", Pattern.CASE_INSENSITIVE);

    /** Apps where a sideways swipe acts on a message. */
    static final Pattern MAIL = Pattern.compile("mail|outlook|inbox|messages|messaging|whatsapp|telegram", Pattern.CASE_INSENSITIVE);

    static final int ALLOW = 0;
    static final int ASK = 1;
    static final int BLOCK = 2;

    static final class Verdict {
        final int level;
        final String why;
        Verdict(int level, String why) { this.level = level; this.why = why; }
    }

    private static final Verdict OK = new Verdict(ALLOW, "");

    private Risk() { }

    private static Verdict ask(String why) { return new Verdict(ASK, why); }

    private static Verdict block(String why) { return new Verdict(BLOCK, why); }

    /** Everything about the screen comes from Android, never from the AI. For typing, `what` is the whole field as it will read afterwards. */
    static Verdict assess(String op, String own, String app, String packageName, String title, String name, boolean password, String what, String text) {
        String where = app + " " + packageName + " " + title;
        if (own.equals(packageName)) return block("Kiki itself is in front. Open the app you need first.");
        if (VAULT.matcher(where).find()) return block("Password and security screens stay off limits.");
        if (op.equals("look")) return OK;
        if (MONEY.matcher(where).find() || PHONE_MONEY.matcher(where).find()) return block("Banking and payment apps stay off limits. Please do this part yourself.");
        if (op.equals("scroll")) return OK;
        // Play mode, where the person gives each order aloud. A sideways swipe in a mail app can file or delete a message.
        if (op.equals("swipe")) return (what.equals("left") || what.equals("right")) && MAIL.matcher(where).find() ? ask("A sideways swipe here can move or delete a message.") : OK;
        if (op.equals("tap")) return DANGER.matcher(name).find() ? ask("This presses \"" + (name.length() > 80 ? name.substring(0, 80) : name) + "\".") : SYSTEM.matcher(where).find() ? ask("This can change how your phone works.") : OK;
        if (op.equals("type")) {
            if (password) return block("That is a password field. Please type it yourself.");
            if (SYSTEM.matcher(where).find()) return ask("This types into a settings screen.");
            if (text.indexOf('\n') >= 0 || text.indexOf('\r') >= 0) return ask("This text has line breaks, which can send a message.");
            if (CARRIES.matcher(what).find()) return ask("This is a long web address, which can carry your information to a website.");
            return OK;
        }
        if (op.equals("click")) {
            if (password) return OK;
            if (name.trim().isEmpty()) return ask("Android does not say what this button is.");
            if (DANGER.matcher(name).find() || DANGER.matcher(what).find()) return ask("This presses \"" + (name.length() > 80 ? name.substring(0, 80) : name) + "\".");
            if (SYSTEM.matcher(where).find()) return ask("This can change how your phone works.");
            return OK;
        }
        return block("Unknown action.");
    }
}
