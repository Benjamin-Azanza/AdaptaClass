import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateBy,
} from 'class-validator';
import {
  MAX_OPCION_LEN,
  MAX_TEXTO_LEN,
  OPTIONS_PER_QUESTION,
} from '../question-rules';

const trim = (value: unknown): unknown =>
  typeof value === 'string' ? value.trim() : value;

const IsOneOfTheOptions = () =>
  ValidateBy({
    name: 'isOneOfTheOptions',
    validator: {
      validate: (value, args) => {
        const { opciones } = args!.object as { opciones?: unknown };
        return Array.isArray(opciones) && opciones.includes(value);
      },
      defaultMessage: () =>
        'La respuesta correcta debe ser una de las opciones',
    },
  });

/** A complete, valid question. */
export class QuestionDto {
  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @IsNotEmpty({ message: 'La pregunta no puede estar vacía' })
  @MaxLength(MAX_TEXTO_LEN)
  texto: string;

  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(trim) : value,
  )
  @IsArray()
  @ArrayMinSize(OPTIONS_PER_QUESTION)
  @ArrayMaxSize(OPTIONS_PER_QUESTION)
  @ArrayUnique({ message: 'Las opciones deben ser distintas' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true, message: 'Las opciones no pueden estar vacías' })
  @MaxLength(MAX_OPCION_LEN, { each: true })
  opciones: string[];

  @Transform(({ value }: { value: unknown }) => trim(value))
  @IsString()
  @IsOneOfTheOptions()
  respuesta_correcta: string;
}
