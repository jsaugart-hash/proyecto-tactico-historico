import { schema, t, type SchemaType } from '@colyseus/schema';
import { PlazaActor } from './plaza.ts';

export const VILLALAR_PROTOCOL = 1;

export const VillalarActor = PlazaActor.extend({
  team: t.string(),
  alive: t.boolean().default(true),
  health: t.uint8().view(1).default(100),
  resistance: t.float32().view(1).default(100),
  cure: t.boolean().view(1).default(false),
  carrying: t.boolean().view(1).default(false),
}, 'VillalarActor');
export type VillalarActor = SchemaType<typeof VillalarActor>;

export const LetterPosition = schema({ x:t.float32(), z:t.float32() },'LetterPosition');

export const VillalarState = schema({
  version:t.uint8().default(VILLALAR_PROTOCOL),
  eraId:t.string().default('medieval'),
  tick:t.uint32().default(0),
  phase:t.string().default('lobby'),
  startAt:t.uint32().default(0),
  bellAt:t.uint32().default(0),
  chooseBy:t.uint32().default(0),
  nextAt:t.uint32().default(0),
  stage:t.uint8().default(0),
  radius:t.float32().default(0),
  nextRadius:t.float32().default(0),
  destination:t.string().default(''),
  firstDelivery:t.string().default(''),
  letterStatus:t.string().default('ground'),
  letter:t.ref(LetterPosition),
  winner:t.string().default(''),
  ending:t.string().default(''),
  notice:t.string().default('Esperando a los dos bandos'),
  round:t.uint32().default(1),
  entities:t.map(VillalarActor).view(),
},'VillalarState');
export type VillalarState = SchemaType<typeof VillalarState>;

export const commands = ['interact','recover','challenge','A','B'] as const;
export type Command = typeof commands[number];
export function validCommand(value: unknown): value is Command {
  return typeof value === 'string' && commands.some(command => command === value);
}
