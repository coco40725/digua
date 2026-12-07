namespace Shop.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class HttpPostAttribute(string template = "") : Attribute
{
    public string Template { get; } = template;
}
