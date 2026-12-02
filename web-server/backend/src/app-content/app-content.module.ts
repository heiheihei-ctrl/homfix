import { Module } from '@nestjs/common';
import { AppCategoriesController } from './app-categories.controller';
import { AppContentController } from './app-content.controller';

@Module({
  controllers: [AppContentController, AppCategoriesController],
})
export class AppContentModule {}
