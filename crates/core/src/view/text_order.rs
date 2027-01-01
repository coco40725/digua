use std::cmp::Ordering;

/// 照畫面上的字典順序比兩段文字：先不分大小寫，標點在數字前、數字在字母前；只差大小寫時小寫在前。
#[must_use]
pub fn compare_text(left: &str, right: &str) -> Ordering {
    let left_keys = left.chars().map(measure_char_rank);
    let right_keys = right.chars().map(measure_char_rank);

    left_keys
        .cmp(right_keys)
        .then_with(|| compare_case(left, right))
}

fn measure_char_rank(character: char) -> (u8, char) {
    let lowered = character.to_lowercase().next().unwrap_or(character);
    let class = if character.is_alphabetic() {
        2
    } else {
        u8::from(character.is_numeric())
    };

    (class, lowered)
}

fn compare_case(left: &str, right: &str) -> Ordering {
    let left_cases = left.chars().map(char::is_uppercase);
    let right_cases = right.chars().map(char::is_uppercase);

    left_cases.cmp(right_cases)
}

/// 不是規則：計算細節
#[cfg(test)]
mod calculation_tests {
    use std::cmp::Ordering;

    use super::compare_text;

    #[test]
    fn letters_compare_without_case_first() {
        assert_eq!(compare_text("apple", "Banana"), Ordering::Less);
    }

    #[test]
    fn lowercase_comes_before_uppercase_when_only_case_differs() {
        assert_eq!(compare_text("order", "Order"), Ordering::Less);
    }

    #[test]
    fn punctuation_and_digits_come_before_letters() {
        assert_eq!(compare_text("_draft", "alpha"), Ordering::Less);
        assert_eq!(compare_text("9", "a"), Ordering::Less);
        assert_eq!(compare_text("/orders", "1"), Ordering::Less);
    }
}
