/// 一個測試和它上面那行例子。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SpecExample {
    pub function_name: String,
    pub text: Option<String>,
    pub line: usize,
}
