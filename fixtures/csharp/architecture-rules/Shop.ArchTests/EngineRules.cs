using System.Text.RegularExpressions;
using ArchUnitNET.Domain;
using ArchUnitNET.Fluent;
using ArchUnitNET.Loader;
using ArchUnitNET.xUnit;
using Xunit;
using static ArchUnitNET.Fluent.ArchRuleDefinition;

namespace Shop.ArchTests;

public sealed partial class EngineRules
{
    private const string PostbackPattern = @"^Shop\.Postback(\.|$)";
    private static readonly Architecture ShopArchitecture = new ArchLoader().LoadAssemblies(typeof(Shop.Engine.FormEngine).Assembly).Build();
    private static readonly IObjectProvider<IType> FormTypes = Types().That().ResideInNamespaceOrBelow("Shop.Forms").As("Forms");

    [Fact]
    public void Engine_DoesNotUseForms()
    {
        Types().That().ResideInNamespace("Shop.Engine").Should().NotDependOnAny(FormTypes).Because("the engine does not know any form").Check(ShopArchitecture);
    }

    [Fact]
    public void Engine_DoesNotUsePostback()
    {
        Types().That().ResideInNamespaceMatching(Engine().ToString()).Should().NotDependOnAnyTypesThat().ResideInNamespaceMatching(PostbackPattern).Check(ShopArchitecture);
    }

    [Theory]
    [InlineData("Orders", "Returns")]
    [InlineData("Returns", "Orders")]
    public void Forms_DoNotUseEachOther(string form, string otherForm)
    {
        Types().That().ResideInNamespace($"Shop.Forms.{form}").Should().NotDependOnAny(Types().That().ResideInNamespace("Shop.Forms." + otherForm)).Check(ShopArchitecture);
    }

    [Fact]
    public void Reports_OnlyUseTheEngine()
    {
        Types().That().ResideInNamespace("Shop.Reports").Should().OnlyDependOnTypesThat().ResideInNamespace("Shop.Engine").Check(ShopArchitecture);
    }

    [Fact]
    public void NamespaceFromAnArray_IsSkipped()
    {
        var engineNamespaces = new[] { "Shop.Engine" };

        Types().That().ResideInNamespace(engineNamespaces[0]).Should().NotDependOnAny(FormTypes).Check(ShopArchitecture);
    }

    [Fact]
    public void NameFilter_IsSkipped()
    {
        Types().That().ResideInNamespace("Shop.Engine").And().HaveNameEndingWith("Engine").Should().NotDependOnAny(FormTypes).Check(ShopArchitecture);
    }

    [GeneratedRegex(@"^Shop\.Engine(\.|$)")]
    private static partial Regex Engine();
}
