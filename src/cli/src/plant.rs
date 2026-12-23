//! 工厂数据（`GET /plants`、`GET /plants/{id}`）的解析与展示。
//!
//! 字段按 camelCase 收；缺省即「待确认」：文本空着不硬编。

use serde::Deserialize;
use serde_json::Value;

/// 工厂列表的表头。
const HEADER_NAME: &str = "厂名";
const HEADER_CAPACITY: &str = "产能";
/// 文本字段缺省时的显示。
const UNKNOWN: &str = "待确认";

/// 一家厂。`id`、`name` 必备，其余缺省。
#[derive(Debug, Clone, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Plant {
    pub id: String,
    pub name: String,
    /// 产能，一句人话，如「月产 50 万件」。
    #[serde(default)]
    pub capacity: Option<String>,
    /// 产品列表。
    #[serde(default)]
    pub products: Vec<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub contact: Option<String>,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
}

/// 解析 `/plants` 原文：接受工厂数组，也接受 `{"plants": [...]}` 这类包一层。
pub fn parse_plants(raw: &str) -> Result<Vec<Plant>, String> {
    let value: Value =
        serde_json::from_str(raw).map_err(|error| format!("解析失败（{}）", error))?;
    let items: Vec<Value> = match value {
        Value::Array(items) => items,
        Value::Object(object) => object
            .get("plants")
            .or_else(|| object.get("data"))
            .or_else(|| object.get("items"))
            .and_then(Value::as_array)
            .cloned()
            .ok_or_else(|| "既不是工厂数组，也没有 plants 字段".to_string())?,
        other => {
            return Err(format!(
                "工厂列表应为数组或含 plants 数组的对象，实际是 {}",
                kind_of(&other)
            ))
        }
    };
    items
        .into_iter()
        .map(|item| {
            serde_json::from_value::<Plant>(item)
                .map_err(|error| format!("工厂字段不符（{}）", error))
        })
        .collect()
}

/// 解析 `/plants/{id}` 原文：接受工厂对象，也接受 `{"plant": {...}}` 这类包一层。
pub fn parse_plant(raw: &str) -> Result<Plant, String> {
    let value: Value =
        serde_json::from_str(raw).map_err(|error| format!("解析失败（{}）", error))?;
    let plant = match &value {
        Value::Object(object) => object
            .get("plant")
            .or_else(|| object.get("data"))
            .filter(|inner| inner.is_object())
            .cloned()
            .unwrap_or(value),
        _ => value,
    };
    serde_json::from_value::<Plant>(plant).map_err(|error| format!("工厂字段不符（{}）", error))
}

/// `JSON` 值的类别，只用于出错时的人话。
fn kind_of(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "布尔值",
        Value::Number(_) => "数字",
        Value::String(_) => "字符串",
        Value::Array(_) => "数组",
        Value::Object(_) => "对象",
    }
}

/// 列表：两列短表格（厂名、产能），末尾带总数。
pub fn render_list(plants: &[Plant]) -> String {
    if plants.is_empty() {
        return "还没有收录任何工厂。\n".to_string();
    }
    let name_width = plants
        .iter()
        .map(|plant| display_width(&plant.name))
        .chain(std::iter::once(display_width(HEADER_NAME)))
        .max()
        .unwrap_or(0);
    let mut out = String::new();
    push_row(&mut out, HEADER_NAME, HEADER_CAPACITY, name_width);
    for plant in plants {
        push_row(
            &mut out,
            &plant.name,
            text_or_unknown(&plant.capacity),
            name_width,
        );
    }
    out.push_str(&format!("\n共 {} 家\n", plants.len()));
    out
}

/// 详情：标题、一行定位、逐项字段；空着的文本不印。
pub fn render_detail(plant: &Plant) -> String {
    let mut out = String::new();
    let name = plant.name.trim();
    let city = plant
        .city
        .as_deref()
        .map(str::trim)
        .filter(|city| !city.is_empty());
    match city {
        Some(city) => out.push_str(&format!("{} · {}\n", name, city)),
        None => out.push_str(&format!("{}\n", name)),
    }
    out.push('\n');

    push_field(&mut out, "地址", plant.address.as_deref());
    push_field(&mut out, "产能", plant.capacity.as_deref());
    let products = plant
        .products
        .iter()
        .map(|product| product.trim())
        .filter(|product| !product.is_empty())
        .collect::<Vec<_>>()
        .join("、");
    push_field(&mut out, "产品", Some(products.as_str()));
    push_field(&mut out, "联系人", plant.contact.as_deref());
    push_field(&mut out, "电话", plant.phone.as_deref());
    push_field(&mut out, "备注", plant.notes.as_deref());
    out
}

/// 一个「标签  值」行；值为空就不印。
fn push_field(out: &mut String, label: &str, value: Option<&str>) {
    let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) else {
        return;
    };
    out.push_str(label);
    out.push_str("  ");
    out.push_str(value);
    out.push('\n');
}

/// 表格一行：左列按显示宽度补齐，右列贴后。
fn push_row(out: &mut String, left: &str, right: &str, left_width: usize) {
    out.push_str(left);
    let padding = left_width.saturating_sub(display_width(left)) + 2;
    out.push_str(&" ".repeat(padding));
    out.push_str(right);
    out.push('\n');
}

/// 文本字段：空着就当"待确认"，不硬编。
fn text_or_unknown(value: &Option<String>) -> &str {
    match value {
        Some(text) if !text.trim().is_empty() => text,
        _ => UNKNOWN,
    }
}

/// 终端显示宽度：CJK 与全角按两格算，用来对齐涉中文的表格。
pub fn display_width(text: &str) -> usize {
    text.chars().map(|ch| if is_wide(ch) { 2 } else { 1 }).sum()
}

fn is_wide(ch: char) -> bool {
    matches!(
        ch,
        '\u{1100}'..='\u{115F}'
            | '\u{2E80}'..='\u{A4CF}'
            | '\u{AC00}'..='\u{D7A3}'
            | '\u{F900}'..='\u{FAFF}'
            | '\u{FE10}'..='\u{FE19}'
            | '\u{FE30}'..='\u{FE6F}'
            | '\u{FF00}'..='\u{FF60}'
            | '\u{FFE0}'..='\u{FFE6}'
            | '\u{1F300}'..='\u{1F64F}'
            | '\u{1F900}'..='\u{1F9FF}'
            | '\u{20000}'..='\u{2FFFD}'
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 固定的工厂载荷：一家字段齐，一家只有最少字段。
    const PLANTS_JSON: &str = r#"[
  {
    "id": "nanjing-valve",
    "name": "南京阀门厂",
    "capacity": "月产 2 万件",
    "products": ["闸阀", "球阀", "止回阀"],
    "city": "南京",
    "address": "江宁区将军大道 88 号",
    "contact": "王工",
    "phone": "025 5555 0102",
    "notes": "支持来图加工"
  },
  {
    "id": "chuzhou-heater",
    "name": "滁州暖气片厂",
    "city": "滁州"
  }
]"#;

    fn plants() -> Vec<Plant> {
        parse_plants(PLANTS_JSON).unwrap()
    }

    #[test]
    fn parses_plain_array() {
        let plants = plants();
        assert_eq!(plants.len(), 2);
        assert_eq!(plants[0].id, "nanjing-valve");
        assert_eq!(plants[1].capacity, None);
        assert_eq!(plants[0].products, vec!["闸阀", "球阀", "止回阀"]);
    }

    #[test]
    fn parses_wrapped_array() {
        let raw = format!(r#"{{"plants": {}}}"#, PLANTS_JSON);
        let plants = parse_plants(&raw).unwrap();
        assert_eq!(plants.len(), 2);
    }

    #[test]
    fn rejects_non_list_body_with_reason() {
        let error = parse_plants(r#"{"message":"oops"}"#).unwrap_err();
        assert!(error.contains("plants 字段"), "{}", error);
    }

    #[test]
    fn parses_single_plant_plain_and_wrapped() {
        let plant =
            parse_plant(r#"{"id":"nanjing-valve","name":"南京阀门厂","capacity":"月产 2 万件"}"#)
                .unwrap();
        assert_eq!(plant.name, "南京阀门厂");

        let wrapped =
            parse_plant(r#"{"plant":{"id":"nanjing-valve","name":"南京阀门厂"}}"#).unwrap();
        assert_eq!(wrapped.id, "nanjing-valve");
    }

    #[test]
    fn rejects_plant_without_name() {
        let error = parse_plant(r#"{"id":"nanjing-valve"}"#).unwrap_err();
        assert!(error.contains("工厂字段不符"), "{}", error);
    }

    #[test]
    fn list_table_has_header_names_and_capacity() {
        let rendered = render_list(&plants());
        let lines: Vec<&str> = rendered.lines().collect();
        assert!(lines[0].starts_with(HEADER_NAME), "{}", lines[0]);
        assert!(lines[0].contains(HEADER_CAPACITY), "{}", lines[0]);
        assert!(lines[1].starts_with("南京阀门厂"), "{}", lines[1]);
        assert!(lines[1].ends_with("月产 2 万件"), "{}", lines[1]);
        assert!(lines[2].starts_with("滁州暖气片厂"), "{}", lines[2]);
        assert!(lines[2].contains(UNKNOWN), "{}", lines[2]);
        assert!(rendered.ends_with("共 2 家\n"), "{}", rendered);
    }

    #[test]
    fn list_aligns_cjk_names_by_display_width() {
        // 「滁州暖气片厂」宽 12，「南京阀门厂」宽 10，表头「厂名」宽 4 ⇒ 左列补到 12，
        // 右列都从第 14 格起。
        let rendered = render_list(&plants());
        let column_of = |needle: &str| {
            rendered
                .lines()
                .find(|line| line.contains(needle))
                .map(|line| display_width(&line[..line.find(needle).unwrap()]))
                .unwrap()
        };
        assert_eq!(column_of("月产"), 14);
        assert_eq!(column_of(UNKNOWN), 14);
    }

    #[test]
    fn empty_list_says_so() {
        assert_eq!(render_list(&[]), "还没有收录任何工厂。\n");
    }

    #[test]
    fn detail_shows_title_and_known_fields() {
        let rendered = render_detail(&plants()[0]);
        let lines: Vec<&str> = rendered.lines().collect();
        assert_eq!(lines[0], "南京阀门厂 · 南京");
        assert!(
            rendered.contains("地址  江宁区将军大道 88 号"),
            "{}",
            rendered
        );
        assert!(rendered.contains("产能  月产 2 万件"), "{}", rendered);
        assert!(
            rendered.contains("产品  闸阀、球阀、止回阀"),
            "{}",
            rendered
        );
        assert!(rendered.contains("联系人  王工"), "{}", rendered);
        assert!(rendered.contains("电话  025 5555 0102"), "{}", rendered);
        assert!(rendered.contains("备注  支持来图加工"), "{}", rendered);
    }

    #[test]
    fn detail_omits_empty_fields() {
        let rendered = render_detail(&plants()[1]);
        assert_eq!(rendered.lines().next().unwrap(), "滁州暖气片厂 · 滁州");
        assert!(!rendered.contains("地址"), "空着的地址不该印：{}", rendered);
        assert!(!rendered.contains("产品"), "空着的产品不该印：{}", rendered);
    }

    #[test]
    fn display_width_counts_cjk_double() {
        assert_eq!(display_width("南京阀门厂"), 10);
        assert_eq!(display_width("滁州暖气片厂"), 12);
        assert_eq!(display_width("厂名"), 4);
    }
}
