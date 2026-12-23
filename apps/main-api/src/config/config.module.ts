import { Global, Module } from '@nestjs/common';
import { MAIN_CONFIG, mainConfig } from './app.config';

/** Provides the typed MAIN_CONFIG object everywhere. */
@Global()
@Module({
  providers: [{ provide: MAIN_CONFIG, useFactory: mainConfig }],
  exports: [MAIN_CONFIG],
})
export class ConfigModule {}
