namespace Shop.Web;

public sealed class EndpointRouteBuilder
{
    public EndpointRouteBuilder MapGroup(string prefix) => this;

    public EndpointRouteBuilder MapGet(string pattern, Delegate handler) => this;

    public EndpointRouteBuilder MapPost(string pattern, Delegate handler) => this;

    public EndpointRouteBuilder MapControllerRoute(string name, string pattern) => this;
}
