//! 退出码。语义单点定义在这里，各命令只消费，不带字面量。
//!
//! 2 与 3 的分界一句话：输入写法没错、对象缺席 = 3。

/// 跑通。
pub const OK: i32 = 0;
/// 用法或环境错：参数不认识、连不上接口、返回体不是 JSON。
pub const USAGE: i32 = 2;
/// 目标缺席：请求写法没错，但没这家厂（HTTP 404）。
pub const NOT_FOUND: i32 = 3;

#[cfg(test)]
mod tests {
    use super::*;

    /// 冻结锚点：三码互不相同且恰为 0、2、3，谁改常量的值，`cargo test` 直接红。
    #[test]
    fn codes_are_pinned() {
        assert_eq!([OK, USAGE, NOT_FOUND], [0, 2, 3]);
    }
}
