using System.Data;

namespace Shop.Ads;

public sealed class MachineCodes
{
    private readonly CodeList list = new("SELECT code FROM ads.machine");

    public Task<IEnumerable<string>> LoadAsync(IDbConnection connection) => list.LoadAsync(connection);
}
