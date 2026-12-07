namespace Shop.HotChocolate;

public sealed class RequestExecutorBuilder
{
    public RequestExecutorBuilder AddQueryType<TQuery>() => this;
}
