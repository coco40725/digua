/// 函式名可以開頭的動詞；新的動詞加在這裡。
pub const VERBS: &[&str] = &[
    "add", "analyze", "apply", "as", "build", "classify", "collect", "compare", "compute",
    "convert", "count", "create", "decode", "describe", "detect", "emit", "encode", "ensure",
    "expand", "export", "extend", "extract", "filter", "find", "format", "group", "has", "insert",
    "into", "is", "list", "load", "locate", "lint", "main", "map", "mark", "match", "measure",
    "merge", "needs", "new", "parse", "publish", "push", "read", "remove", "render", "replace",
    "report", "resolve", "run", "save", "sort", "split", "start", "to", "trace", "validate",
    "walk", "write",
];

/// 函式名不能出現的介系詞（`by` 可以）。
pub const PREPOSITIONS: &[&str] = &["of", "with", "for", "from", "as", "without"];

/// 型別名不能用的籠統字。
pub const VAGUE_TYPE_WORDS: &[&str] = &[
    "Manager",
    "Common",
    "Misc",
    "Info",
    "Wrapper",
    "Family",
    "Tally",
    "Assembler",
    "Coordinator",
    "Merging",
];
