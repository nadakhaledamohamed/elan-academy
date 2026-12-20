using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PremiumAcademy.API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AuditLogAppendOnly : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // The activity log is append-only. The API has no route that changes it, and the database
            // itself refuses UPDATE, DELETE and TRUNCATE, so a bug or a stray query cannot rewrite history.
            migrationBuilder.Sql("""
                CREATE FUNCTION audit_logs_are_append_only() RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'The activity log cannot be changed or deleted.' USING ERRCODE = 'restrict_violation';
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER audit_logs_no_change BEFORE UPDATE OR DELETE ON "AuditLogs"
                    FOR EACH ROW EXECUTE FUNCTION audit_logs_are_append_only();
                CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON "AuditLogs"
                    FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_are_append_only();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER IF EXISTS audit_logs_no_truncate ON "AuditLogs";
                DROP TRIGGER IF EXISTS audit_logs_no_change ON "AuditLogs";
                DROP FUNCTION IF EXISTS audit_logs_are_append_only();
                """);
        }
    }
}
