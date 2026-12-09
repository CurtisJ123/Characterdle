using Characterdle.Server.Features.BugReports;
using Characterdle.Server.Infrastructure.Auth;

namespace Characterdle.Server.Features.Announcements;

public static partial class AnnouncementEndpoints
{
    private static void MapBugReports(IEndpointRouteBuilder app, RouteGroupBuilder admin)
    {
        var reports = app.MapGroup("/api/bug-reports").WithTags("Bug reports")
            .AddEndpointFilter(SafeRequestAsync).AddEndpointFilter(async (context, next) =>
            {
                var auth = context.HttpContext.RequestServices.GetRequiredService<ICurrentSupabaseUserAccessor>();
                var user = await auth.GetCurrentUserAsync(context.HttpContext.RequestAborted);
                if (user is null) return Results.Unauthorized();
                context.HttpContext.Items[typeof(SubmitBugReport)] = user.UserId;
                return await next(context);
            });
        reports.MapGet("/characters", async (IBugReportRepository repo, CancellationToken ct) =>
            Results.Ok(await repo.CharactersAsync(ct)));
        reports.MapPost("/", async (SubmitBugReport request, HttpContext context, IBugReportRepository repo,
            [FromKeyedServices("bug-reports")] AnnouncementCommentLimiter limiter, CancellationToken ct) =>
        {
            if (request.Kind is not ("character" or "quote" or "episode_ladder" or "site"))
                return Invalid("kind", "Choose a report type.");
            if (string.IsNullOrWhiteSpace(request.Details) || request.Details.Length > 2000 || HasInvalidControls(request.Details))
                return Invalid("details", "Describe the issue in 1 to 2,000 characters.");
            if (request.Kind == "character" ? request.CharacterId is null or <= 0 : request.CharacterId is not null)
                return Invalid("characterId", "Choose a character only for a character error.");
            var reporter = (Guid)context.Items[typeof(SubmitBugReport)]!;
            using var lease = limiter.TryAcquire(reporter);
            if (!lease.IsAcquired) return Results.Problem("Please wait a minute before sending another report.", statusCode: 429);
            return await repo.SubmitAsync(reporter, request, ct) ? Results.StatusCode(201) : Invalid("characterId", "Choose an existing character.");
        });
        admin.MapGet("/bug-reports/latest", async (IBugReportRepository repo, CancellationToken ct) =>
            Results.Ok(new { id = await repo.LatestIdAsync(ct) }));
        admin.MapGet("/bug-reports", async (int? page, IBugReportRepository repo, CancellationToken ct) =>
            ValidPage(page) ? Results.Ok(await repo.ListAsync(page ?? 1, ct)) : Invalid("page", "Invalid page."));
        admin.MapPut("/bug-reports/{id:guid}/solved", async (Guid id, SetReportSolved request, IBugReportRepository repo, CancellationToken ct) =>
            request.Solved is not bool solved ? Invalid("solved", "Choose solved or unsolved.")
                : await repo.SetSolvedAsync(id, solved, ct) ? Results.NoContent() : Results.NotFound());
    }
}
