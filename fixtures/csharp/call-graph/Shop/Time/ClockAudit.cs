namespace Shop.Time;

public sealed class ClockAudit(IClock clock, ClockSettings settings)
{
    public string Stamp()
    {
        var label = settings.Label;
        var offset = settings.OffsetMinutes;

        return $"{label}:{clock.Now:O}:{offset}";
    }
}
