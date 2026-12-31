CREATE TABLE "best_scores" (
	"player_id" uuid NOT NULL,
	"board" text NOT NULL,
	"period" text NOT NULL,
	"rules_version" integer NOT NULL,
	"run_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"points" integer NOT NULL,
	"platforms_reached" integer NOT NULL,
	"achieved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "best_scores_player_id_board_period_rules_version_pk" PRIMARY KEY("player_id","board","period","rules_version"),
	CONSTRAINT "best_scores_board" CHECK ("best_scores"."board" in ('global', 'weekly', 'daily'))
);
--> statement-breakpoint
CREATE TABLE "player_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_identities_subject" UNIQUE("kind","subject"),
	CONSTRAINT "player_identities_kind" CHECK ("player_identities"."kind" in ('guest', 'steam'))
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nickname" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"platform" text NOT NULL,
	"seed" bigint NOT NULL,
	"rules_version" integer NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"inputs" jsonb,
	"ticks" integer,
	"points" integer,
	"platforms_reached" integer,
	"rescues" integer,
	"best_streak" integer,
	CONSTRAINT "runs_mode" CHECK ("runs"."mode" in ('infinite', 'daily', 'challenge')),
	CONSTRAINT "runs_platform" CHECK ("runs"."platform" in ('web', 'steam', 'android', 'ios')),
	CONSTRAINT "runs_status" CHECK ("runs"."status" in ('open', 'finished'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"player_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "best_scores" ADD CONSTRAINT "best_scores_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "best_scores" ADD CONSTRAINT "best_scores_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_identities" ADD CONSTRAINT "player_identities_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "best_scores_top" ON "best_scores" USING btree ("board","period","rules_version","points" DESC NULLS FIRST,"achieved_at","player_id");--> statement-breakpoint
CREATE INDEX "best_scores_platform_top" ON "best_scores" USING btree ("board","period","rules_version","platform","points" DESC NULLS FIRST,"achieved_at","player_id");--> statement-breakpoint
CREATE INDEX "best_scores_run" ON "best_scores" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "player_identities_player" ON "player_identities" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "rate_limits_window" ON "rate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "runs_player" ON "runs" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "runs_open" ON "runs" USING btree ("expires_at") WHERE "runs"."status" = 'open';--> statement-breakpoint
CREATE INDEX "runs_with_inputs" ON "runs" USING btree ("finished_at") WHERE "runs"."inputs" is not null;--> statement-breakpoint
CREATE INDEX "sessions_player" ON "sessions" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "sessions_expires" ON "sessions" USING btree ("expires_at");