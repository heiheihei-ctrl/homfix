import { Module } from '@nestjs/common';
import { AppCategoriesController } from './app-categories.controller';
import { AppContentController } from './app-content.controller';
import { AppReleasesController } from './app-releases.controller';

@Module({
  controllers: [AppContentController, AppCategoriesController, AppReleasesController],
})
export class AppContentModule {}
