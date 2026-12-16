import 'reflect-metadata';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PAYMENT_CALLBACK } from './mobile/assure-pay-client';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { json } from 'express';
import { join } from 'path';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
    bodyParser: false,
  });
  // Compose has one trusted Nginx hop. Direct deployments ignore forwarded IPs.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 0));
  app.use(json({ limit: '20mb' }));

  // 后台上传的图片（分类图标等）以静态文件方式提供，避免把 base64 塞进接口
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  app.useStaticAssets(join(process.cwd(), 'default-category-icons'), {
    prefix: '/uploads/categories/',
  });
  app.useStaticAssets(join(process.cwd(), 'default-home-icons'), {
    prefix: '/uploads/home-icons/',
  });

  // 全局路由前缀：所有接口统一走 /api
  app.setGlobalPrefix('api', {
    exclude: [{ path: PAYMENT_CALLBACK, method: RequestMethod.POST }],
  });

  // 允许前端开发环境跨域（生产环境通过 Nginx 同源反向代理）
  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // DTO 校验：剔除未声明字段，自动做类型转换
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // 统一错误响应结构
  app.useGlobalFilters(new ApiExceptionFilter());

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');

  Logger.log(`Homfix API 已启动: http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
