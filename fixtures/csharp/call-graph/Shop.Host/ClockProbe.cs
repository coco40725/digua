using Shop.Time;

namespace Shop.Host;

public static class ClockProbe
{
    public static DateTimeOffset ReadAcrossProjects(IClock clock, SystemClock systemClock, ClockSettings settings)
    {
        _ = settings.Label;
        settings.OffsetMinutes = 480;

        return clock.Now > systemClock.Now ? clock.Now : systemClock.Now;
    }
}
