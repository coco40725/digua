using Nest;

namespace Shop.Integrations;

public static class LegacySearchSettings
{
    public static ConnectionSettings Create() => new ConnectionSettings().DefaultIndex("legacy-orders");
}
