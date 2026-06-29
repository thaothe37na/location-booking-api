import {
  Entity,
  Tree,
  Column,
  PrimaryGeneratedColumn,
  TreeChildren,
  TreeParent,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity('locations')
@Tree('materialized-path')
export class Location {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  building: string | null;

  @Column()
  name: string;

  @Column({ unique: true })
  locationNumber: string;

  @Column({ type: 'varchar', nullable: true })
  department: string | null;

  @Column({ nullable: true, type: 'int' })
  capacity: number | null;

  @Column({ type: 'varchar', nullable: true })
  openTime: string | null;

  @TreeChildren()
  children: Location[];

  @TreeParent()
  parent: Location;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date;
}
