import { IsOptional, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: '用户名不能为空' })
  @MaxLength(64)
  username!: string;

  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  @MinLength(6, { message: '密码至少 6 位' })
  @MaxLength(64)
  password!: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: '新密码至少 8 位' })
  @MaxLength(64)
  newPassword?: string;
}
