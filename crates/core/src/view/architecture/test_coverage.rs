use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::view::architecture::TestReference;

/// 從專案測試類別推算出的靜態測試覆蓋：涵蓋對應、無測試的關鍵類別與無人引用的類別。
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct TestCoverage {
    pub test_class_count: usize,
    pub testable_class_count: usize,
    pub tested_class_count: usize,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub tests_by_class: BTreeMap<String, Vec<TestReference>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub high_risk_uncovered: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub orphan_classes: Vec<String>,
}

impl TestCoverage {
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.test_class_count == 0
            && self.testable_class_count == 0
            && self.tested_class_count == 0
            && self.tests_by_class.is_empty()
            && self.high_risk_uncovered.is_empty()
            && self.orphan_classes.is_empty()
    }
}
