using Microsoft.Extensions.DependencyInjection;
using Shop.Commands;

namespace Shop.Tests;

public static class CellTestServices
{
    public static IServiceCollection AddFakeNotifier(this IServiceCollection services) => services.AddScoped<ICellNotifier, EmailCellNotifier>();
}
