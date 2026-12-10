namespace Shop.Ads;

public static class LayoutSwitch
{
    public static void UseArchivedLayouts() => AdQueries.SelectLayouts = "SELECT code FROM ads.layout_archive";
}
