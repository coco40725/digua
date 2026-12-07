namespace Shop.Api.Web;

[AttributeUsage(AttributeTargets.Class)]
public sealed class RouteAttribute(string template) : Attribute
{
    public string Template { get; } = template;
}
