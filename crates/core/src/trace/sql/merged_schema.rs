use crate::schema::SchemaTable;

/// 三種來源依優先序合併後的資料表，以及解析不了、被略過的陳述式。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct MergedSchema {
    pub tables: Vec<SchemaTable>,
    pub unparsed_statements: Vec<String>,
}
