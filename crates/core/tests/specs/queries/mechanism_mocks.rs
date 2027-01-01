//! 功能：用指令查報告
//! 規則：`mock`、`mocks` 資料夾裡的程式不算進機制

use digua_core::schema::{ChannelKind, ChannelOperation, ChannelTouch, Evidence};

use crate::fixtures::mechanism::{DRAFTS, WRITE, build_extended_answer, create_touch};

/// 兩個函式都寫草稿，一個放在 `src/mocks/`、一個放在 `src/backup/`：只多列出後面那個
#[test]
fn writers_in_a_mock_folder_are_left_out() {
    assert_eq!(list_draft_writers("src/mocks/fake.ts"), [WRITE]);
    assert_eq!(
        list_draft_writers("src/backup/fake.ts"),
        ["ts:src/backup/fake.ts:fakeDraft", WRITE]
    );
}

fn list_draft_writers(path: &str) -> Vec<String> {
    let writer = format!("ts:{path}:fakeDraft");
    let touch = ChannelTouch {
        evidence: Some(Evidence {
            path: path.to_owned(),
            line: 1,
            touch_lines: Vec::new(),
        }),
        ..create_touch(
            &writer,
            (ChannelKind::Storage, ChannelOperation::Write),
            DRAFTS,
        )
    };
    let mut writers: Vec<String> =
        build_extended_answer("channel:app.*.draft", &[&writer], vec![touch])
            .writers
            .into_iter()
            .map(|found| found.touch.symbol)
            .collect();

    writers.sort();

    writers
}
