use crate::schema::{ChannelKind, ChannelTouch};

const MIN_LITERAL_LENGTH: usize = 4;
const WILDCARD: char = '*';
const KEY_PUNCTUATION: [char; 3] = [WILDCARD, '.', ':'];

/// 兩個讀寫點是不是同一個通道：通道一樣、同一個 key 函式產生的 key，
/// 或同一個儲存區裡兩個 key 樣式都有夠長的固定字、而且可能對到同一個 key。
#[must_use]
pub fn is_linked_channel(left: &ChannelTouch, right: &ChannelTouch) -> bool {
    if left.channel == right.channel {
        return true;
    }

    if left.key_function.is_some() && left.key_function == right.key_function {
        return true;
    }

    is_overlapping_key(left, right)
}

fn is_overlapping_key(left: &ChannelTouch, right: &ChannelTouch) -> bool {
    let (Some((left_area, left_key)), Some((right_area, right_key))) =
        (left.channel.split_once(':'), right.channel.split_once(':'))
    else {
        return false;
    };
    let is_comparable = left.kind == ChannelKind::Storage
        && right.kind == ChannelKind::Storage
        && left_area == right_area
        && count_literal_chars(left_key) >= MIN_LITERAL_LENGTH
        && count_literal_chars(right_key) >= MIN_LITERAL_LENGTH;

    is_comparable && is_glob_overlap(left_key, right_key)
}

fn count_literal_chars(key: &str) -> usize {
    key.chars()
        .filter(|key_char| !KEY_PUNCTUATION.contains(key_char))
        .count()
}

fn is_glob_overlap(left_key: &str, right_key: &str) -> bool {
    let left_chars: Vec<char> = left_key.chars().collect();
    let right_chars: Vec<char> = right_key.chars().collect();
    let mut reachable = vec![false; (left_chars.len() + 1) * (right_chars.len() + 1)];

    if let Some(first) = reachable.first_mut() {
        *first = true;
    }

    for left_index in 0..=left_chars.len() {
        for right_index in 0..=right_chars.len() {
            advance_cell(
                &mut reachable,
                (&left_chars, &right_chars),
                (left_index, right_index),
            );
        }
    }

    reachable.last().copied().unwrap_or(false)
}

fn advance_cell(
    reachable: &mut [bool],
    (left_chars, right_chars): (&[char], &[char]),
    (left_index, right_index): (usize, usize),
) {
    let width = right_chars.len() + 1;
    let is_reached = reachable
        .get(left_index * width + right_index)
        .copied()
        .unwrap_or(false);

    if !is_reached {
        return;
    }

    let steps = list_glob_steps(
        left_chars.get(left_index).copied(),
        right_chars.get(right_index).copied(),
    );

    for (left_step, right_step) in steps {
        let target = (left_index + left_step) * width + right_index + right_step;

        if let Some(cell) = reachable.get_mut(target) {
            *cell = true;
        }
    }
}

fn list_glob_steps(left_char: Option<char>, right_char: Option<char>) -> Vec<(usize, usize)> {
    match (left_char, right_char) {
        (Some(WILDCARD), Some(_)) | (Some(_), Some(WILDCARD)) => vec![(1, 0), (0, 1)],
        (Some(WILDCARD), None) => vec![(1, 0)],
        (None, Some(WILDCARD)) => vec![(0, 1)],
        (Some(left), Some(right)) if left == right => vec![(1, 1)],
        _ => Vec::new(),
    }
}

/// 功能：用指令查報告
/// 規則：兩個地方的儲存 key 有可能是同一個，就當成同一份儲存；固定的字太少、或不同儲存區的不算
#[cfg(test)]
mod storage_keys_tests {
    use super::is_linked_channel;
    use crate::schema::{ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch};

    /// `ims.*.unsaved.v1` 和 `ims.record.unsaved.v1` 算同一份儲存
    #[test]
    fn a_key_pattern_links_to_a_key_it_can_produce() {
        let pattern = create_touch("localStorage:ims.*.unsaved.v1:*:*", None);
        let concrete = create_touch("localStorage:ims.record.unsaved.v1:*:*", None);

        assert!(is_linked_channel(&pattern, &concrete));
    }

    /// 草稿的 key 和 `ims.locale` 不算同一份
    #[test]
    fn keys_that_differ_in_a_fixed_part_are_separate_channels() {
        let drafts = create_touch("localStorage:ims.*.unsaved.v1:*:*", None);
        let locale = create_touch("localStorage:ims.locale", None);

        assert!(!is_linked_channel(&drafts, &locale));
    }

    /// key 整個是 `*`、完全讀不出來時，不會跟草稿連在一起
    #[test]
    fn a_key_with_too_few_fixed_chars_links_only_to_the_same_channel() {
        let anything = create_touch("localStorage:*", None);
        let drafts = create_touch("localStorage:ims.*.unsaved.v1:*:*", None);

        assert!(!is_linked_channel(&anything, &drafts));
    }

    /// localStorage 和 sessionStorage 裡同名的 key，是兩份儲存
    #[test]
    fn the_same_key_in_another_storage_area_is_another_channel() {
        let local = create_touch("localStorage:ims.locale", None);
        let session = create_touch("sessionStorage:ims.locale", None);

        assert!(!is_linked_channel(&local, &session));
    }

    /// 兩邊的 key 由同一個函式產生，就算讀不出內容，也算同一份
    #[test]
    fn keys_from_the_same_key_function_are_one_channel() {
        let writer = create_touch("localStorage:*", Some("ts:src/keys.ts:draftKeyOf"));
        let reader = create_touch("localStorage:**", Some("ts:src/keys.ts:draftKeyOf"));

        assert!(is_linked_channel(&writer, &reader));
    }

    fn create_touch(channel: &str, key_function: Option<&str>) -> ChannelTouch {
        ChannelTouch {
            from: "ts:src/a.ts:a".to_owned(),
            kind: ChannelKind::Storage,
            op: ChannelOperation::Write,
            api: "localStorage.setItem".to_owned(),
            channel: channel.to_owned(),
            key_source: ChannelKeySource::Template,
            key_function: key_function.map(str::to_owned),
            via: None,
            handlers: Vec::new(),
            evidence: None,
        }
    }
}
