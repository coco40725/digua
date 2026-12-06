namespace Shop.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class HttpPutAttribute(string template = "") : Attribute
{
    public string Template { get; } = template;
}
