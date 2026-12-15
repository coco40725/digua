use digua_core::query::{
    Mechanism, MechanismBreak, MechanismBreakReason, MechanismChannel, MechanismStep,
    MechanismStore, MechanismTouch, MechanismTrigger, MechanismWriter,
};
use digua_core::schema::{ChannelKind, ChannelOperation};
use digua_core::ui_language::UiLanguage;

const INDENT: &str = "  ";

/// 把機制寫成給人讀的文字：每一段一個標題，呼叫樹一層縮排一次，只有一條路的接成一行。
#[must_use]
pub fn render_mechanism(mechanism: &Mechanism, language: UiLanguage) -> String {
    let mut lines: Vec<String> = Vec::new();

    push_channels(&mut lines, &mechanism.channels, language);
    push_triggers(&mut lines, &mechanism.triggers, language);
    push_writers(&mut lines, &mechanism.writers, language);
    push_starts(&mut lines, mechanism, language);
    push_breaks(&mut lines, &mechanism.breaks, language);
    push_tests(&mut lines, mechanism, language);

    lines.join("\n")
}

fn push_heading(lines: &mut Vec<String>, (english, chinese): (&str, &str), language: UiLanguage) {
    if !lines.is_empty() {
        lines.push(String::new());
    }

    lines.push(language.select(english, chinese).to_owned());
}

fn push_channels(lines: &mut Vec<String>, channels: &[MechanismChannel], language: UiLanguage) {
    push_heading(lines, ("Channels", "通道"), language);

    if channels.is_empty() {
        lines.push(describe_nothing(language));
    }

    for channel in channels {
        lines.push(format!(
            "{INDENT}{} {}",
            describe_kind(channel.kind, language),
            channel.channel
        ));
        lines.extend(
            channel
                .touches
                .iter()
                .map(|touch| format!("{INDENT}{INDENT}- {}", describe_touch(touch, language))),
        );
    }
}

fn push_triggers(lines: &mut Vec<String>, triggers: &[MechanismTrigger], language: UiLanguage) {
    push_heading(lines, ("After a trigger", "觸發之後做什麼"), language);

    if triggers.is_empty() {
        lines.push(describe_nothing(language));
    }

    for trigger in triggers {
        lines.push(format!(
            "{INDENT}- {} {}  {}",
            describe_operation(trigger.touch.op, language),
            trigger.touch.channel,
            describe_place(&trigger.touch)
        ));

        for flow in &trigger.flows {
            push_step(lines, flow, 2, language);
        }
    }
}

fn push_writers(lines: &mut Vec<String>, writers: &[MechanismWriter], language: UiLanguage) {
    push_heading(
        lines,
        ("Who writes it (callers)", "誰會寫進來（往上找呼叫者）"),
        language,
    );

    if writers.is_empty() {
        lines.push(describe_nothing(language));
    }

    for writer in writers {
        lines.push(format!(
            "{INDENT}- {} {}  {}",
            describe_operation(writer.touch.op, language),
            writer.touch.channel,
            describe_place(&writer.touch)
        ));

        for caller in &writer.callers.next {
            push_step(lines, caller, 2, language);
        }
    }
}

fn push_starts(lines: &mut Vec<String>, mechanism: &Mechanism, language: UiLanguage) {
    for start in &mechanism.starts {
        let heading = format!(
            "{} ({})",
            start.callees.name,
            describe_location(&start.callees)
        );

        push_heading(lines, (&heading, &heading), language);
        lines.push(format!(
            "{INDENT}{}",
            language.select("Callers", "往上：誰會觸發它")
        ));
        push_children(lines, &start.callers, language);
        lines.push(format!(
            "{INDENT}{}",
            language.select("Callees", "往下：它碰到的儲存和 API")
        ));
        push_children(lines, &start.callees, language);
    }
}

fn push_children(lines: &mut Vec<String>, step: &MechanismStep, language: UiLanguage) {
    if step.next.is_empty() {
        lines.push(format!(
            "{INDENT}{INDENT}{}",
            describe_nothing(language).trim_start()
        ));
    }

    for next in &step.next {
        push_step(lines, next, 2, language);
    }
}

fn push_breaks(lines: &mut Vec<String>, breaks: &[MechanismBreak], language: UiLanguage) {
    push_heading(
        lines,
        ("Static analysis cannot tell", "靜態讀不準的地方"),
        language,
    );

    if breaks.is_empty() {
        lines.push(describe_nothing(language));
    }

    for found in breaks {
        lines.push(format!(
            "{INDENT}- {}  {}: {}",
            found.touch.name,
            describe_place(&found.touch),
            describe_break(found.reason, language)
        ));
    }
}

fn push_tests(lines: &mut Vec<String>, mechanism: &Mechanism, language: UiLanguage) {
    push_heading(
        lines,
        ("Tests that reach it", "碰到這個機制的測試"),
        language,
    );

    if mechanism.tests.is_empty() {
        lines.push(describe_nothing(language));
    }

    for test in &mechanism.tests {
        lines.push(format!("{INDENT}- {} ({})", test.path, test.classes));
    }
}

fn push_step(lines: &mut Vec<String>, step: &MechanismStep, depth: usize, language: UiLanguage) {
    let chain = collect_chain(step);
    let names: Vec<&str> = chain.iter().map(|link| link.name.as_str()).collect();
    let Some(last) = chain.last() else {
        return;
    };

    lines.push(format!(
        "{}- {}{}",
        INDENT.repeat(depth),
        names.join(" → "),
        describe_landmark(last, language)
    ));

    for next in &last.next {
        push_step(lines, next, depth + 1, language);
    }
}

fn collect_chain(step: &MechanismStep) -> Vec<&MechanismStep> {
    let mut chain = vec![step];
    let mut current = step;

    while let ([only], true) = (current.next.as_slice(), is_plain(current)) {
        chain.push(only);
        current = only;
    }

    chain
}

fn is_plain(step: &MechanismStep) -> bool {
    step.stores.is_empty() && step.requests.is_empty()
}

fn describe_landmark(step: &MechanismStep, language: UiLanguage) -> String {
    let stores = step
        .stores
        .iter()
        .map(|store| describe_store(store, language));
    let requests = step
        .requests
        .iter()
        .map(|request| format!("{} {request}", language.select("request", "請求")));
    let landmarks: Vec<String> = stores.chain(requests).collect();

    if landmarks.is_empty() {
        return String::new();
    }

    format!("  ⇒ {}", landmarks.join(language.select("; ", "；")))
}

fn describe_store(store: &MechanismStore, language: UiLanguage) -> String {
    format!(
        "{} {}",
        describe_operation(store.op, language),
        store.channel
    )
}

fn describe_touch(touch: &MechanismTouch, language: UiLanguage) -> String {
    let via = touch.via.as_ref().map_or_else(String::new, |via| {
        format!("  {} {via}", language.select("via", "經過"))
    });

    format!(
        "{} {}  {}  {}{via}",
        describe_operation(touch.op, language),
        touch.name,
        describe_place(touch),
        touch.api
    )
}

fn describe_place(touch: &MechanismTouch) -> String {
    touch.location.clone().unwrap_or_default()
}

fn describe_location(step: &MechanismStep) -> String {
    step.location.clone().unwrap_or_default()
}

fn describe_nothing(language: UiLanguage) -> String {
    format!("{INDENT}{}", language.select("(none)", "（沒有）"))
}

fn describe_kind(kind: ChannelKind, language: UiLanguage) -> &'static str {
    match kind {
        ChannelKind::Storage => language.select("storage", "儲存"),
        ChannelKind::Connectivity => language.select("connectivity", "連線"),
        ChannelKind::Lifecycle => language.select("lifecycle", "生命週期"),
        ChannelKind::Event => language.select("event", "事件"),
        ChannelKind::Timer => language.select("timer", "計時"),
        ChannelKind::Background => language.select("background", "背景"),
    }
}

fn describe_operation(op: ChannelOperation, language: UiLanguage) -> &'static str {
    match op {
        ChannelOperation::Read => language.select("read", "讀"),
        ChannelOperation::Write => language.select("write", "寫"),
        ChannelOperation::Remove => language.select("remove", "刪"),
        ChannelOperation::Scan => language.select("scan", "掃整個"),
        ChannelOperation::Listen => language.select("listen", "監聽"),
        ChannelOperation::Check => language.select("check", "檢查"),
        ChannelOperation::Emit => language.select("emit", "送出"),
        ChannelOperation::Open => language.select("open", "開啟"),
        ChannelOperation::Schedule => language.select("schedule", "排程"),
        ChannelOperation::Register => language.select("register", "註冊"),
    }
}

fn describe_break(reason: MechanismBreakReason, language: UiLanguage) -> &'static str {
    match reason {
        MechanismBreakReason::LibraryListener => language.select(
            "listens through a library; the event name matches but the library is not followed",
            "透過函式庫監聽，事件名稱對得上，但沒有追進函式庫裡",
        ),
        MechanismBreakReason::DynamicKey => {
            language.select("the key is decided at run time", "key 是執行時才決定的")
        }
        MechanismBreakReason::UnresolvedParameter => language.select(
            "the key is a parameter and no caller passes a readable value",
            "key 是參數，呼叫端也讀不出來",
        ),
    }
}
