using NetArchTest.Rules;
using Xunit;

namespace Shop.ArchTests;

public sealed class PostbackRules
{
    [Fact]
    public void Postback_DoesNotUseForms()
    {
        var result = Types.InAssembly(typeof(Shop.Engine.FormEngine).Assembly).That().ResideInNamespace("Shop.Postback").ShouldNot().HaveDependencyOn("Shop.Forms").GetResult();

        Assert.True(result.IsSuccessful);
    }

    [Fact]
    public void Reports_DoNotUsePostbackOrForms()
    {
        var result = Types.InAssembly(typeof(Shop.Engine.FormEngine).Assembly).That().ResideInNamespace("Shop.Reports").Should().NotHaveDependencyOnAny("Shop.Postback", "Shop.Forms").GetResult();

        Assert.True(result.IsSuccessful);
    }

    [Fact]
    public void Engine_DoesNotUseReports()
    {
        Forbid("Shop.Engine", "Shop.Reports");
    }

    private static void Forbid(string fromNamespace, string toNamespace)
    {
        var result = Types.InAssembly(typeof(Shop.Engine.FormEngine).Assembly).That().ResideInNamespace(fromNamespace).ShouldNot().HaveDependencyOn(toNamespace).GetResult();

        Assert.True(result.IsSuccessful);
    }
}
