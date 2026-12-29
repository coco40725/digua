using Microsoft.Playwright;
using Xunit;

namespace Shop.Tests.Levels;

[Trait("Feature", "庫存")]
public sealed class StockPageTests(IPage page)
{
    [Fact(DisplayName = "打開庫存頁")]
    [Trait("Rule", "登入後看得到庫存")]
    public Task Open() => page.GotoAsync("/stock");

    [Fact(Skip = "等新版頁面")]
    public Task Close() => Task.CompletedTask;

    public Task Helper() => Task.CompletedTask;
}
