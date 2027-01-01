//! 功能：用指令查報告
//! 規則：從一個事件往下追，看得到它觸發的函式最後動了哪份儲存、打了哪支 API

use digua_core::query::MechanismStep;

use crate::fixtures::mechanism::{CLEAR, SEND, SYNC, SYNC_HOOK, build_answer, collect_steps};

/// 恢復連線時會同步草稿，追得到其中一步動到一份儲存、另一步送出 `Mutation.saveDraft`
#[test]
fn a_listener_flows_through_its_handler_to_storage_and_requests() {
    let mechanism = build_answer("kind:connectivity");
    let trigger: Vec<MechanismStep> = mechanism
        .triggers
        .iter()
        .filter(|trigger| trigger.touch.symbol == SYNC_HOOK)
        .flat_map(|trigger| trigger.flows.clone())
        .collect();
    let roots: Vec<&str> = trigger.iter().map(|flow| flow.symbol.as_str()).collect();
    let steps: Vec<&MechanismStep> = trigger.iter().flat_map(collect_steps).collect();
    let clear = find_step(&steps, CLEAR).map(|step| step.stores.len());
    let send = find_step(&steps, SEND).map(|step| step.requests.clone());

    assert_eq!(roots, vec![SYNC]);
    assert_eq!(clear, Some(1));
    assert_eq!(send, Some(vec!["Mutation.saveDraft".to_owned()]));
}

fn find_step<'steps>(steps: &[&'steps MechanismStep], id: &str) -> Option<&'steps MechanismStep> {
    steps.iter().copied().find(|step| step.symbol == id)
}
