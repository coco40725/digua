use crate::trace::NodeLayer;
use crate::view::{CardKind, strip_extension_block};

const TABLE_PREFIX: &str = "table:";
const EXTERNAL_PREFIX: &str = "external:";
const FRONTEND_PREFIX: &str = "ts:";
const CSHARP_PREFIX: &str = "cs:";
const CONSTRUCTOR: &str = "#ctor";
const INTERFACE_PREFIX: char = 'I';

/// 一個節點畫在哪張卡：卡的 key、種類、標題。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardIdentity {
    pub key: String,
    pub kind: CardKind,
    pub title: String,
}

impl CardIdentity {
    #[must_use]
    pub fn resolve(symbol_id: &str, layer: NodeLayer, title_hint: &str) -> Self {
        if let Some(table) = symbol_id.strip_prefix(TABLE_PREFIX) {
            return Self::create(symbol_id, CardKind::Table, table);
        }

        if let Some(service) = symbol_id.strip_prefix(EXTERNAL_PREFIX) {
            return Self::create(symbol_id, CardKind::External, service);
        }

        if layer == NodeLayer::Page {
            return Self::create(symbol_id, CardKind::Page, title_hint);
        }

        if symbol_id.starts_with(FRONTEND_PREFIX) {
            return resolve_file_card(symbol_id);
        }

        resolve_csharp_card(symbol_id)
            .unwrap_or_else(|| Self::create(symbol_id, CardKind::Class, title_hint))
    }

    fn create(key: &str, kind: CardKind, title: &str) -> Self {
        Self {
            key: key.to_owned(),
            kind,
            title: title.to_owned(),
        }
    }
}

fn resolve_file_card(symbol_id: &str) -> CardIdentity {
    let path = symbol_id.split(':').nth(1).unwrap_or(symbol_id);
    let title = path.rsplit('/').next().unwrap_or(path);

    CardIdentity::create(&format!("{FRONTEND_PREFIX}{path}"), CardKind::File, title)
}

fn resolve_csharp_card(symbol_id: &str) -> Option<CardIdentity> {
    let (assembly, member_path) = split_csharp_id(symbol_id)?;
    let type_name = strip_extension_block(find_csharp_type(member_path)?);
    let raw_title = type_name.rsplit('.').next().unwrap_or(type_name);
    let title = format_generic_title(raw_title);
    let kind = if is_interface_name(&title) {
        CardKind::Interface
    } else {
        CardKind::Class
    };

    Some(CardIdentity::create(
        &compute_csharp_class_key(assembly, type_name),
        kind,
        &title,
    ))
}

/// C# 型別的卡片 key：`cs:<namespace>.<型別>`；沒有 namespace 的型別前面補組件名。
#[must_use]
pub fn compute_csharp_class_key(assembly: &str, type_path: &str) -> String {
    if type_path.contains('.') {
        return format!("{CSHARP_PREFIX}{type_path}");
    }

    format!("{CSHARP_PREFIX}{assembly}.{type_path}")
}

fn find_csharp_type(member_path: &str) -> Option<&str> {
    let cut = member_path.find(['(', '#']).unwrap_or(member_path.len());
    let (prefix, rest) = member_path.split_at(cut);

    if let Some(type_name) = prefix.strip_suffix('.') {
        return is_constructor_tail(rest).then_some(type_name);
    }

    let (type_name, member) = prefix.rsplit_once('.')?;

    (!type_name.is_empty() && !member.is_empty()).then_some(type_name)
}

fn is_constructor_tail(rest: &str) -> bool {
    rest.strip_prefix(CONSTRUCTOR)
        .is_some_and(|after| after.is_empty() || after.starts_with(['(', '#']))
}

/// 把 `cs:<assembly>:<字母>:` 開頭去掉，剩下成員的完整路徑；格式不對時是 `None`。
#[must_use]
pub fn strip_csharp_head(symbol_id: &str) -> Option<&str> {
    split_csharp_id(symbol_id).map(|(_, member_path)| member_path)
}

/// 從 `cs:<assembly>:<字母>:<路徑>` 切出組件名和完整路徑；格式不對時是 `None`。
#[must_use]
pub fn split_csharp_id(symbol_id: &str) -> Option<(&str, &str)> {
    let rest = symbol_id.strip_prefix(CSHARP_PREFIX)?;
    let (assembly, rest) = rest.split_once(':')?;
    let (letter, member_path) = rest.split_once(':')?;
    let is_letter = letter.len() == 1
        && letter
            .chars()
            .all(|character| character.is_ascii_uppercase());

    (!assembly.is_empty() && is_letter && !member_path.is_empty())
        .then_some((assembly, member_path))
}

fn format_generic_title(name: &str) -> String {
    let Some((base, arity_text)) = name.split_once('`') else {
        return name.to_owned();
    };
    let Ok(arity) = arity_text.parse::<usize>() else {
        return base.to_owned();
    };

    match arity {
        0 => base.to_owned(),
        1 => format!("{base}<T>"),
        count => {
            let params = (1..=count)
                .map(|index| format!("T{index}"))
                .collect::<Vec<_>>()
                .join(", ");

            format!("{base}<{params}>")
        }
    }
}

fn is_interface_name(title: &str) -> bool {
    let mut characters = title.chars();

    characters.next() == Some(INTERFACE_PREFIX)
        && characters
            .next()
            .is_some_and(|character| character.is_ascii_uppercase())
}

#[cfg(test)]
fn resolve_key(symbol_id: &str) -> (String, CardKind, String) {
    let identity = CardIdentity::resolve(symbol_id, NodeLayer::Backend, "hint");

    (identity.key, identity.kind, identity.title)
}

/// 功能：MR 審核的畫布
/// 規則：後端一個類別一張卡，前端一個檔案一張卡，頁面自己一張卡
#[cfg(test)]
mod card_owners_tests {
    use super::{CardIdentity, resolve_key};
    use crate::trace::NodeLayer;
    use crate::view::CardKind;

    /// 讀訂單的方法放在 `OrderService` 卡上
    #[test]
    fn csharp_method_lands_on_its_type_card() {
        let resolved = resolve_key("cs:Api:M:Shop.Orders.OrderService.Load(System.Int32)");

        assert_eq!(
            resolved,
            (
                "cs:Shop.Orders.OrderService".to_owned(),
                CardKind::Class,
                "OrderService".to_owned()
            )
        );
    }

    /// 建構子放在它自己的類別 `Order` 卡上
    #[test]
    fn constructor_lands_on_its_type_card() {
        assert_eq!(
            resolve_key("cs:Api:M:Shop.Order.#ctor(System.Int32)").0,
            "cs:Shop.Order"
        );
    }

    /// `loadOrders` 放在 `orders.ts` 卡上
    #[test]
    fn frontend_symbol_lands_on_its_file_card() {
        assert_eq!(
            resolve_key("ts:web/src/orders.ts:loadOrders"),
            (
                "ts:web/src/orders.ts".to_owned(),
                CardKind::File,
                "orders.ts".to_owned()
            )
        );
    }

    /// `/orders` 頁面不併進 `App.tsx`，自己一張卡
    #[test]
    fn page_symbol_is_its_own_page_card() {
        let identity =
            CardIdentity::resolve("ts:web/App.tsx:route:/orders", NodeLayer::Page, "/orders");

        assert_eq!(identity.kind, CardKind::Page);
        assert_eq!(identity.key, "ts:web/App.tsx:route:/orders");
    }

    /// 看不出屬於哪個類別的方法自己一張卡
    #[test]
    fn unrecognised_id_keeps_its_own_card_with_the_hint_title() {
        assert_eq!(
            resolve_key("cs:Api:M:Main"),
            (
                "cs:Api:M:Main".to_owned(),
                CardKind::Class,
                "hint".to_owned()
            )
        );
    }
}

/// 功能：MR 審核的畫布
/// 規則：名稱以大寫 I 開頭、後面接大寫字母的型別標成介面
#[cfg(test)]
mod interface_names_tests {
    use super::resolve_key;
    use crate::view::CardKind;

    /// `IOrderRepository` 是介面卡，`Item` 是類別卡
    #[test]
    fn type_named_like_an_interface_is_an_interface_card() {
        assert_eq!(
            resolve_key("cs:Api:M:Shop.IOrderRepository.Save").1,
            CardKind::Interface
        );
        assert_eq!(resolve_key("cs:Api:M:Shop.Item.Save").1, CardKind::Class);
    }
}

/// 功能：MR 審核的畫布
/// 規則：泛型類別的卡片標題寫出型別參數
#[cfg(test)]
mod generic_titles_tests {
    use super::resolve_key;

    /// 顯示 `MinJsonResult<T>`、`PairCache<T1, T2>`，不顯示編譯器的寫法
    #[test]
    fn generic_csharp_type_displays_type_parameters_in_title() {
        assert_eq!(
            resolve_key("cs:Api:M:Shop.MinJsonResult`1.ToString").2,
            "MinJsonResult<T>"
        );
        assert_eq!(
            resolve_key("cs:Api:M:Shop.PairCache`2.Get").2,
            "PairCache<T1, T2>"
        );
    }
}
