use crate::view::{find_extension_member, remove_extension_segments, strip_csharp_head};

const CSHARP_PREFIX: &str = "cs:";
const FRONTEND_PREFIX: &str = "ts:";

/// 節點在卡片那一列的名字：名稱的最後一段；名稱還是 C# id 時從 id 切出成員名。
#[must_use]
pub fn format_member_name(symbol_id: &str, name: &str) -> String {
    if let Some(extension_member) = find_extension_member(name) {
        return extension_member.to_owned();
    }

    if !name.starts_with(CSHARP_PREFIX) {
        return name.rsplit('.').next().unwrap_or(name).to_owned();
    }

    find_csharp_member(symbol_id).map_or_else(|| list_last_segment(symbol_id), str::to_owned)
}

/// 路徑清單上一步的名字：名稱還是 id 時，C# 取「型別.成員」，其他取 id 的最後一段。
#[must_use]
pub fn format_symbol_name(symbol_id: &str, name: &str) -> String {
    if !name.starts_with(CSHARP_PREFIX) && !name.starts_with(FRONTEND_PREFIX) {
        return name.to_owned();
    }

    let Some(member_path) = find_member_path(symbol_id) else {
        return list_last_segment(symbol_id);
    };
    let readable_path = remove_extension_segments(member_path);
    let segments: Vec<&str> = readable_path.rsplit('.').take(2).collect();
    let ordered: Vec<&str> = segments.into_iter().rev().collect();

    ordered.join(".")
}

fn find_member_path(symbol_id: &str) -> Option<&str> {
    let member_path = strip_csharp_head(symbol_id)?;
    let cut = member_path.find(['(', '#']).unwrap_or(member_path.len());

    (cut > 0).then(|| &member_path[..cut])
}

fn find_csharp_member(symbol_id: &str) -> Option<&str> {
    find_member_path(symbol_id)?
        .split('.')
        .skip(1)
        .filter(|segment| !segment.is_empty())
        .last()
}

fn list_last_segment(symbol_id: &str) -> String {
    symbol_id.rsplit(':').next().unwrap_or(symbol_id).to_owned()
}

#[cfg(test)]
mod tests {
    use super::{format_member_name, format_symbol_name};

    #[test]
    fn member_name_is_the_last_segment_of_the_name() {
        assert_eq!(
            format_member_name("cs:Api:M:Shop.OrderService.Load", "OrderService.Load"),
            "Load"
        );
    }

    #[test]
    fn member_name_falls_back_to_the_csharp_id() {
        assert_eq!(
            format_member_name(
                "cs:Api:M:Shop.IOrders.Save(Shop.Order)",
                "cs:Api:M:Shop.IOrders.Save(Shop.Order)"
            ),
            "Save"
        );
    }

    #[test]
    fn symbol_name_keeps_a_readable_name() {
        assert_eq!(format_symbol_name("ts:web/a.ts:load", "load"), "load");
    }

    #[test]
    fn symbol_name_of_a_csharp_id_is_type_and_member() {
        assert_eq!(
            format_symbol_name(
                "cs:Api:M:Shop.Orders.IOrders.Save(Shop.Order)",
                "cs:Api:M:Shop.Orders.IOrders.Save(Shop.Order)"
            ),
            "IOrders.Save"
        );
    }
}
