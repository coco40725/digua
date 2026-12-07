namespace Shop.Api.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class HttpPostAttribute(string template = "") : Attribute
{
    public string Template { get; } = template;
}
