use crate::schema::{ChannelKind, ChannelTouch};

/// 機制的起點：一種通道、通道名稱裡的一段字、或 symbol id（含路徑）裡的一段字；比對不分大小寫。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MechanismSeed {
    Kind(ChannelKind),
    Channel(String),
    Symbol(String),
}

const KIND_NAMES: [(&str, ChannelKind); 6] = [
    ("storage", ChannelKind::Storage),
    ("connectivity", ChannelKind::Connectivity),
    ("lifecycle", ChannelKind::Lifecycle),
    ("event", ChannelKind::Event),
    ("timer", ChannelKind::Timer),
    ("background", ChannelKind::Background),
];

impl MechanismSeed {
    pub fn parse(text: &str) -> Result<Self, String> {
        let Some((prefix, value)) = text.split_once(':') else {
            return Err(format!("{text} needs a kind:, channel: or symbol: prefix"));
        };
        let lowered_value = value.trim().to_lowercase();

        match prefix.trim() {
            "kind" => parse_kind(&lowered_value).map(Self::Kind),
            "channel" => Ok(Self::Channel(lowered_value)),
            "symbol" => Ok(Self::Symbol(lowered_value)),
            _ => Err(format!(
                "{prefix} is not a seed type; use kind:, channel: or symbol:"
            )),
        }
    }

    /// 解析空白分開的一串起點；一個都沒有也算錯。
    pub fn parse_list(text: &str) -> Result<Vec<Self>, String> {
        let seeds = text
            .split_whitespace()
            .map(Self::parse)
            .collect::<Result<Vec<Self>, String>>()?;

        if seeds.is_empty() {
            return Err(
                "a mechanism needs seeds, e.g. \"kind:connectivity channel:draft\"".to_owned(),
            );
        }

        Ok(seeds)
    }

    /// 這個起點對不對得到一個通道讀寫點；種類和通道只對直接碰到的，symbol 也對包一層轉來的。
    #[must_use]
    pub fn is_matching_touch(&self, touch: &ChannelTouch) -> bool {
        let is_direct = touch.via.is_none();

        match self {
            Self::Kind(kind) => is_direct && touch.kind == *kind,
            Self::Channel(text) => is_direct && touch.channel.to_lowercase().contains(text),
            Self::Symbol(text) => touch.from.to_lowercase().contains(text),
        }
    }

    #[must_use]
    pub fn symbol_text(&self) -> Option<&str> {
        match self {
            Self::Symbol(text) => Some(text),
            Self::Kind(_) | Self::Channel(_) => None,
        }
    }
}

fn parse_kind(value: &str) -> Result<ChannelKind, String> {
    KIND_NAMES
        .iter()
        .find(|(name, _)| *name == value)
        .map(|(_, kind)| *kind)
        .ok_or_else(|| {
            format!(
                "{value} is not a channel kind; use storage, connectivity, lifecycle, event, timer or background"
            )
        })
}

/// 功能：用指令查報告
/// 規則：起點可以寫種類、儲存名稱或方法名稱，不分大小寫，能一次給好幾個；寫錯或沒給就報錯
#[cfg(test)]
mod mechanism_seeds_tests {
    use super::MechanismSeed;
    use crate::schema::ChannelKind;

    /// `kind:Storage` 認得；`kind:disk`、`file:drafts`、`drafts` 都報錯
    #[test]
    fn a_seed_names_its_type_before_the_colon() {
        assert_eq!(
            MechanismSeed::parse("kind:Storage"),
            Ok(MechanismSeed::Kind(ChannelKind::Storage))
        );
        assert!(MechanismSeed::parse("kind:disk").is_err());
        assert!(MechanismSeed::parse("file:drafts").is_err());
        assert!(MechanismSeed::parse("drafts").is_err());
    }

    /// `kind:timer channel:Draft` 算兩個起點；只有空白，或其中一個寫錯，就報錯
    #[test]
    fn a_seed_list_splits_on_spaces_and_needs_at_least_one_seed() {
        assert_eq!(
            MechanismSeed::parse_list(" kind:timer  channel:Draft "),
            Ok(vec![
                MechanismSeed::Kind(ChannelKind::Timer),
                MechanismSeed::Channel("draft".to_owned()),
            ])
        );
        assert!(MechanismSeed::parse_list("   ").is_err());
        assert!(MechanismSeed::parse_list("kind:timer drafts").is_err());
    }
}

/// 功能：用指令查報告
/// 規則：透過包裝函式讀寫儲存的地方，用方法名稱才找得到，用儲存名稱找不到
#[cfg(test)]
mod storage_wrappers_tests {
    use super::MechanismSeed;
    use crate::schema::{ChannelKeySource, ChannelKind, ChannelOperation, ChannelTouch};

    /// `readDraft` 透過包裝函式讀草稿，查方法名稱 `readdraft` 找得到，查儲存名稱 `app.draft` 找不到
    #[test]
    fn a_touch_through_a_wrapper_matches_only_a_symbol_seed() {
        let forwarded = create_touch(Some("ts:src/storage.ts:readStored"));
        let channel_seed = MechanismSeed::Channel("app.draft".to_owned());
        let symbol_seed = MechanismSeed::Symbol("readdraft".to_owned());

        assert!(channel_seed.is_matching_touch(&create_touch(None)));
        assert!(!channel_seed.is_matching_touch(&forwarded));
        assert!(symbol_seed.is_matching_touch(&forwarded));
    }

    fn create_touch(via: Option<&str>) -> ChannelTouch {
        ChannelTouch {
            from: "ts:src/drafts.ts:readDraft".to_owned(),
            kind: ChannelKind::Storage,
            op: ChannelOperation::Read,
            api: "localStorage.getItem".to_owned(),
            channel: "localStorage:app.draft".to_owned(),
            key_source: ChannelKeySource::Parameter,
            key_function: None,
            via: via.map(str::to_owned),
            handlers: Vec::new(),
            evidence: None,
        }
    }
}
