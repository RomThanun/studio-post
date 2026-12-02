import { z } from 'zod';

export const uuidSchema = z.string().uuid('Invalid UUID identifier');

export const postTypeSchema = z.enum(['text', 'photo', 'video', 'story']);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច ២ តួអក្សរ · Name must be at least 2 characters').max(120),
  email: z.string().trim().email('អ៊ីមែលមិនត្រឹមត្រូវ · Please enter a valid email address').max(255),
  password: z.string().min(8, 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៨ តួអក្សរ · Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('អ៊ីមែលមិនត្រឹមត្រូវ · Please enter a valid email address').max(255),
  password: z.string().min(1, 'សូមបញ្ចូលពាក្យសម្ងាត់ · Password is required').max(128),
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'សូមបញ្ចូលឈ្មោះយ៉ាងតិច ២ តួអក្សរ · Name must be at least 2 characters')
    .max(120),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'សូមបញ្ចូលពាក្យសម្ងាត់បច្ចុប្បន្ន · Current password is required').max(128),
  newPassword: z
    .string()
    .min(8, 'ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៨ តួអក្សរ · New password must be at least 8 characters')
    .max(128),
});

export const createPostSchema = z.object({
  postType: postTypeSchema,
  caption: z.string().max(63_206, 'Facebook caption exceeds maximum length').default(''),
  firstComment: z.string().max(8_000, 'First comment too long').optional().nullable(),
  linkUrl: z
    .string()
    .trim()
    .url('Link URL must be a valid http(s) URL')
    .max(2_048)
    .optional()
    .nullable()
    .or(z.literal('')),
  mediaIds: z.array(uuidSchema).max(10).default([]),
  targetPageIds: z.array(uuidSchema).min(1, 'Select at least one connected Facebook Page').max(50),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
});

export const publishDirectPostSchema = z.union([
  z.object({
    postId: uuidSchema,
    retryFailedOnly: z.boolean().default(false),
    delaySeconds: z.number().int().min(0).max(120).default(0),
  }),
  z.object({
    postType: postTypeSchema,
    caption: z.string().max(63_206).default(''),
    firstComment: z.string().max(8_000).optional().nullable(),
    linkUrl: z
      .string()
      .trim()
      .url('Link URL must be a valid http(s) URL')
      .max(2_048)
      .optional()
      .nullable()
      .or(z.literal('')),
    mediaIds: z.array(uuidSchema).max(10).default([]),
    targetPageIds: z.array(uuidSchema).min(1, 'Select at least one connected Facebook Page').max(50),
    delaySeconds: z.number().int().min(0).max(120).default(0),
  }),
]);

export const createLiveVideoSchema = z.object({
  pageId: uuidSchema,
  title: z.string().trim().min(1, 'សូមបញ្ចូលចំណងជើង Live · Live title is required').max(255),
  description: z.string().trim().max(5_000).default(''),
});

export const updatePostSchema = z.object({
  caption: z.string().max(63_206).optional(),
  firstComment: z.string().max(8_000).optional().nullable(),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
  action: z.enum(['edit', 'pause', 'resume', 'cancel']).default('edit'),
  targetPageIds: z.array(uuidSchema).min(1).max(50).optional(),
});

export const publishPostSchema = z.object({
  retryFailedOnly: z.boolean().default(false),
  targetPageIds: z.array(uuidSchema).max(50).optional(),
});

export const schedulePostSchema = z.object({
  scheduledAt: z
    .string()
    .datetime({ offset: true, message: 'scheduledAt must be a valid ISO-8601 UTC timestamp' }),
  targetPageIds: z.array(uuidSchema).min(1).max(50).optional(),
});

export const matchTypeSchema = z.enum([
  'keyword_contains',
  'keyword_exact',
  'regex',
  'any',
]);

export const createCommentRuleSchema = z
  .object({
    pageId: uuidSchema,
    name: z.string().trim().min(1, 'Rule name is required').max(120),
    matchType: matchTypeSchema,
    keywords: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
    replyText: z.string().trim().min(1, 'Reply text is required').max(2_000),
    enabled: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.matchType !== 'any' && val.keywords.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['keywords'],
        message: 'Provide at least one keyword or regex pattern unless matchType is "any".',
      });
    }
    if (val.matchType === 'regex') {
      for (const pattern of val.keywords) {
        if (pattern.length > 150) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['keywords'],
            message: 'Regex pattern must be 150 characters or fewer to prevent ReDoS.',
          });
        }
        try {
          new RegExp(pattern, 'iu');
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['keywords'],
            message: `Invalid regular expression: ${pattern}`,
          });
        }
      }
    }
  });

export const updateCommentRuleSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  matchType: matchTypeSchema.optional(),
  keywords: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
  replyText: z.string().trim().min(1).max(2_000).optional(),
  enabled: z.boolean().optional(),
});

export const updatePageSettingsSchema = z.object({
  bannedWords: z.array(z.string().trim().min(1).max(100)).max(200).optional(),
  maxRepliesPerHour: z.number().int().min(1).max(200).optional(),
});

export const telegramInitDataSchema = z.object({
  initData: z.string().min(10, 'Missing Telegram WebApp initData'),
});

export const telegramNotifyPrefsSchema = z.object({
  notifyPublished: z.boolean().optional(),
  notifyFailed: z.boolean().optional(),
  notifyAutoreply: z.boolean().optional(),
});

export const simulateCommentWebhookSchema = z.object({
  pageId: uuidSchema,
  commenterId: z.string().min(1).max(64).default('fb_user_demo_99'),
  message: z.string().min(1).max(2_000),
  postRef: z.string().min(1).max(128).default('demo_post_1001'),
});

export const connectFacebookTokenSchema = z.object({
  accessToken: z
    .string()
    .trim()
    .min(20, 'សូមបញ្ចូល Meta Graph API Access Token ត្រឹមត្រូវ · Please paste a valid Meta Graph API Access Token')
    .max(2_048, 'Access token is too long')
    .refine(
      (val) => !/\s/.test(val),
      'Access Token មិនអាចមានចន្លោះទទេទេ · Access token must not contain spaces'
    ),
});
