namespace Microsoft.Extensions.DependencyInjection;

public static class ServiceCollectionServiceExtensions
{
    public static IServiceCollection AddScoped<TService, TImplementation>(this IServiceCollection services)
        where TService : class
        where TImplementation : class, TService => services;

    public static IServiceCollection AddScoped(this IServiceCollection services, Type serviceType, Type implementationType) => services;
}
