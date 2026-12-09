import { Schema, SchemaFactory, Prop } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ collection: 'people' })
export class Person {
  @Prop({ type: String, required: true, unique: true }) name: string;
  @Prop({ type: String, required: true, enum: ['browser', 'publisher', 'both'] }) role: string;
  /** Profile picture as a data URL (png, jpeg or webp, checked on upload). */
  @Prop({ type: String }) avatar?: string;
}
export const PersonSchema = SchemaFactory.createForClass(Person);

@Schema({ collection: 'sites' })
export class SiteDoc {
  @Prop({ type: String, required: true }) address: string;
  @Prop({ type: String, required: true }) title: string;
  @Prop({ type: String, required: true }) html: string; // sanitised, as stored
  @Prop({ type: String, required: true }) text: string;
  @Prop({ type: [String], default: [] }) links: string[];
  /** One emoji the author picked for the site (text, never an image). */
  @Prop({ type: String }) icon?: string;
  @Prop({ type: Types.ObjectId, required: true }) authorId: Types.ObjectId;
  @Prop({ type: Number, required: true }) version: number;
  @Prop({ type: Date, required: true }) createdAt: Date;
}
export const SiteSchema = SchemaFactory.createForClass(SiteDoc);
SiteSchema.index({ address: 1, version: 1 }, { unique: true });
SiteSchema.index({ title: 'text', text: 'text' }, { weights: { title: 5, text: 1 }, name: 'site_text' });

@Schema({ collection: 'visits' })
export class VisitDoc {
  @Prop({ type: Types.ObjectId, required: true }) personId: Types.ObjectId;
  @Prop({ type: String, required: true }) address: string;
  @Prop({ type: Date, required: true }) at: Date;
  @Prop({ type: String, required: true, enum: ['typed', 'link', 'back', 'forward', 'history', 'search'] }) via: string;
  @Prop({ type: Boolean, required: true }) found: boolean;
  @Prop({ type: Boolean, default: false }) seed: boolean;
}
export const VisitSchema = SchemaFactory.createForClass(VisitDoc);
VisitSchema.index({ personId: 1, at: -1 });

@Schema({ collection: 'navstates' })
export class NavStateDoc {
  @Prop({ type: Types.ObjectId, required: true, unique: true }) personId: Types.ObjectId;
  @Prop({ type: [{ address: String, scrollY: Number, searchQuery: String, _id: false }], default: [] })
  entries: { address: string; scrollY: number; searchQuery?: string }[];
  @Prop({ type: Number, required: true }) index: number;
  /** Open tabs, each with its own back/forward trail. Absent on older data: then entries/index above are the only tab. */
  @Prop({ type: [{ id: String, entries: [{ address: String, scrollY: Number, searchQuery: String, _id: false }], index: Number, _id: false }], default: undefined })
  tabs?: { id: string; entries: { address: string; scrollY: number; searchQuery?: string }[]; index: number }[];
  @Prop({ type: String }) active?: string;
}
export const NavStateSchema = SchemaFactory.createForClass(NavStateDoc);
