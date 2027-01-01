namespace Digua.Extractor.CSharp.Tests.Specs.ApiEntrypoints;

[Collection(ExtractedSnapshotCollection.Name)]
[Trait("Feature", "找出 API 入口")]
[Trait("Rule", "Controller 的方法沒寫路由時，照專案的慣例路由算出路徑")]
public sealed class ConventionalRoutes(ExtractedSnapshot snapshot)
{
    [Fact(DisplayName = "慣例路由有 `legacy` 前綴，方法名結尾的 `Async` 去掉，列成 `POST /legacy/Account/Register`")]
    public void ActionWithoutRouteTemplate_UsesTheConventionalRouteWithoutTheAsyncSuffix()
    {
        var entrypoint = snapshot.FindSymbol("AccountController.RegisterAsync")!.Value.GetProperty("entrypoint");

        Assert.Equal("POST /legacy/Account/Register", entrypoint.GetProperty("route").GetString());
    }
}
