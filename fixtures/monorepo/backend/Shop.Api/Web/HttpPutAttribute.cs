namespace Shop.Api.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class HttpPutAttribute(string template = "") : Attribute
{
    public string Template { get; } = template;
}
